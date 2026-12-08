import mongoose from "mongoose";
import { Redis } from "ioredis";
import pino from "pino";
import { parseSettings } from "./config/env.js";
import { createApp } from "./app.js";
import { User,Session } from "./modules/users/models.js";

const config = parseSettings(process.env);
const log = pino();
const redis = new Redis(config.REDIS_URL,{enableOfflineQueue:false,maxRetriesPerRequest:1,commandTimeout:2000});
redis.on("error",()=>log.warn("Redis unavailable"));
await mongoose.connect(config.MONGODB_URI,{serverSelectionTimeoutMS:4000});
await Promise.all([User.init(),Session.init()]);
const app=createApp(config,async()=>mongoose.connection.readyState===1 && await redis.ping()==="PONG",log);
const server=app.listen(config.PORT,"127.0.0.1",()=>log.info({port:config.PORT},"API listening"));
function shutdown() {
  server.close(async()=>{redis.disconnect();await mongoose.disconnect();});
}
process.once("SIGTERM",shutdown);
process.once("SIGINT",shutdown);
