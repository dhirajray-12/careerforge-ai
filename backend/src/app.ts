import express, { type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import type { Logger } from "pino";
import { ZodError } from "zod";
import { profile, login, register } from "@careerforge/validation";
import { Session, User } from "./modules/users/models.js";
import { digest, lifetime, tokens, Unauthorized } from "./modules/auth/tokens.js";
import type { Settings } from "./config/env.js";

export function createApp(config:Settings, ready:()=>Promise<boolean>, logger?:Logger) {
  const app = express();
  const auth = tokens(config);
  const cookie = {httpOnly:true,secure:config.NODE_ENV==="production",sameSite:"strict" as const,path:"/api/v1/auth"};
  const api = express.Router();
  const dummyHash = bcrypt.hashSync(randomUUID(),12);
  app.disable("x-powered-by");
  if (config.NODE_ENV==="production") app.set("trust proxy","loopback");
  app.use(helmet(), (req,res,next)=>{
    const requestId=randomUUID();
    const start=performance.now();
    res.set("X-Request-ID",requestId).set("Cache-Control","no-store");
    res.on("finish",()=>logger?.info({
      requestId,method:req.method,route:req.route?.path,status:res.statusCode,
      durationMs:Math.round(performance.now()-start)
    },"HTTP request"));
    if (req.headers.origin && req.headers.origin !== config.FRONTEND_URL) {
      res.status(403).json({error:"ORIGIN_DENIED"}); return;
    }
    next();
  },express.json({limit:"16kb"}),cookieParser());
  app.use("/api/v1",api);
  api.get(["/health","/health/live"],(_req,res)=>res.json({status:"live"}));
  api.get("/health/ready",async(_req,res)=>{
    const ok = await ready().catch(()=>false);
    res.status(ok?200:503).json({status:ok?"ready":"unavailable"});
  });
  api.use("/auth",rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-7",legacyHeaders:false,message:{error:"RATE_LIMITED"}}));
  const mobile = (req:express.Request) => !req.headers.origin && req.get("X-CareerForge-Client")==="mobile";
  function sessionResponse(req:express.Request,res:express.Response,refresh:string,expires:number,accessToken:string) {
    if (mobile(req)) res.json({accessToken,refreshToken:refresh});
    else res.cookie("refresh",refresh,{...cookie,expires:new Date(expires*1000)}).json({accessToken});
  }
  function refreshCredential(req:express.Request):unknown {
    return mobile(req) ? req.body?.refreshToken : req.cookies.refresh;
  }
  api.post("/auth/register",async(req,res)=>{
    const data = register.parse(req.body);
    await User.create({email:data.email,name:data.name,passwordHash:await bcrypt.hash(data.password,12)});
    res.status(201).json({registered:true});
  });
  api.post("/auth/login",async(req,res)=>{
    const data = login.parse(req.body);
    const user = await User.findOne({email:data.email}).select("+passwordHash");
    const valid = await bcrypt.compare(data.password,user?.passwordHash ?? dummyHash);
    if (!valid || !user) throw new Unauthorized();
    const sid = randomUUID(), now = Math.floor(Date.now()/1000);
    const refresh = await auth.issue(user.id,sid,true,now+lifetime);
    await Session.create({_id:sid,userId:user._id,nonceHash:digest(refresh),expiresAt:new Date((now+lifetime)*1000)});
    sessionResponse(req,res,refresh,now+lifetime,await auth.issue(user.id,sid,false,now+900));
  });
  api.post("/auth/refresh",async(req,res)=>{
    const old = refreshCredential(req);
    if (typeof old !== "string") throw new Unauthorized();
    const {sid,user,expires} = await auth.verify(old,true);
    const replacement = await auth.issue(user,sid,true,expires);
    const result = await Session.updateOne({_id:sid,userId:user,revoked:false,nonceHash:digest(old),expiresAt:{$gt:new Date()}},{$set:{nonceHash:digest(replacement)}});
    if (!result.modifiedCount) {
      await Session.updateOne({_id:sid,userId:user},{$set:{revoked:true}});
      throw new Unauthorized();
    }
    sessionResponse(req,res,replacement,expires,await auth.issue(user,sid,false,Math.floor(Date.now()/1000)+900));
  });
  api.post("/auth/logout",async(req,res)=>{
    const credential=refreshCredential(req);
    if (credential) {
      const {sid,user} = await auth.verify(credential,true).catch(error=>{
        if (error instanceof Unauthorized) return {sid:undefined,user:undefined};
        throw error;
      });
      if (sid && user) {
        await Session.updateOne({_id:sid,userId:user},{$set:{revoked:true}});
      }
    }
    res.clearCookie("refresh",cookie).sendStatus(204);
  });
  const requireSession:express.RequestHandler=async(req,res,next)=>{
    const header=req.headers.authorization;
    const {sid,user}=await auth.verify(header?.startsWith("Bearer ")?header.slice(7):undefined,false);
    if (!await Session.exists({_id:sid,userId:user,revoked:false,expiresAt:{$gt:new Date()}})) throw new Unauthorized();
    res.locals.user=user;
    res.locals.sid=sid;
    next();
  };
  api.post("/auth/logout-all",requireSession,async(_req,res)=>{
    await Session.updateMany({userId:res.locals.user,revoked:false},{$set:{revoked:true}});
    res.clearCookie("refresh",cookie).sendStatus(204);
  });
  api.use("/users/me",requireSession);
  api.get("/users/me/sessions",async(_req,res)=>{
    const sessions=await Session.find({userId:res.locals.user,revoked:false,expiresAt:{$gt:new Date()}})
      .select("createdAt expiresAt").sort({createdAt:-1}).limit(100).lean();
    res.json(sessions.map(({_id,createdAt,expiresAt})=>({id:_id,createdAt,expiresAt,current:_id===res.locals.sid})));
  });
  api.get("/users/me",async(_req,res)=>{
    const user=await User.findById(res.locals.user).select("name email desiredRole").lean();
    if (!user) throw new Unauthorized();
    res.json(user);
  });
  api.patch("/users/me",async(req,res)=>{
    const user=await User.findByIdAndUpdate(res.locals.user,{$set:profile.parse(req.body)},{new:true}).select("name email desiredRole").lean();
    if (!user) throw new Unauthorized();
    res.json(user);
  });
  app.use((_req,res)=>res.status(404).json({error:"NOT_FOUND"}));
  const errors:ErrorRequestHandler=(err,_req,res,next)=>{
    if (res.headersSent) { next(err); return; }
    if (err instanceof Unauthorized) res.status(401).json({error:"UNAUTHORIZED"});
    else if (err instanceof ZodError || err.type==="entity.parse.failed") res.status(400).json({error:"INVALID_INPUT"});
    else if (err.type==="entity.too.large") res.status(413).json({error:"PAYLOAD_TOO_LARGE"});
    else if (err.code===11000) res.status(409).json({error:"ACCOUNT_CONFLICT"});
    else res.status(500).json({error:"INTERNAL_ERROR"});
  };
  app.use(errors);
  return app;
}
