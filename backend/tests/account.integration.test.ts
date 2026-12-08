import {randomUUID} from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import {afterAll,beforeAll,expect,it,describe} from "vitest";
import {createApp} from "../src/app";
import {User,Session} from "../src/modules/users/models";
import {parseSettings} from "../src/config/env";

const uri=process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)("MongoDB account lifecycle",()=>{
  const database="careerforge_test_"+randomUUID().replaceAll("-","");
  const settings=parseSettings({MONGODB_URI:uri || "mongodb://localhost/test",REDIS_URL:"redis://localhost",FRONTEND_URL:"http://localhost:5173",JWT_ACCESS_SECRET:"t".repeat(40),JWT_REFRESH_SECRET:"r".repeat(40)});
  const app=createApp(settings,async()=>true);
  beforeAll(async()=>{await mongoose.connect(settings.MONGODB_URI,{dbName:database,serverSelectionTimeoutMS:4000});await Promise.all([User.init(),Session.init()]);});
  afterAll(async()=>{if(mongoose.connection.name===database) await mongoose.connection.dropDatabase();await mongoose.disconnect();});
  it("persists only the owner's edits and revokes a replayed session",async()=>{
    const credentials={email:"one@example.test",password:"synthetic-password"};
    await request(app).post("/api/v1/auth/register").send({...credentials,name:"One"}).expect(201);
    await request(app).post("/api/v1/auth/register").send({...credentials,name:"One"}).expect(409);
    const other={...credentials,email:"two@example.test"};
    await request(app).post("/api/v1/auth/register").send({...other,name:"Two"}).expect(201);
    const first=await request(app).post("/api/v1/auth/login").send(credentials).expect(200);
    const second=await request(app).post("/api/v1/auth/login").send(other).expect(200);
    await request(app).patch("/api/v1/users/me").auth(first.body.accessToken,{type:"bearer"}).send({name:"One",desiredRole:"Developer"}).expect(200);
    const own=await request(app).get("/api/v1/users/me").auth(second.body.accessToken,{type:"bearer"}).expect(200);
    expect(own.body.desiredRole).toBe("");expect(own.body.passwordHash).toBeUndefined();
    const cookie=first.headers["set-cookie"][0].split(";")[0];
    const rotated=await request(app).post("/api/v1/auth/refresh").set("Cookie",cookie).expect(200);
    await request(app).post("/api/v1/auth/refresh").set("Cookie",cookie).expect(401);
    await request(app).get("/api/v1/users/me").auth(rotated.body.accessToken,{type:"bearer"}).expect(401);
    await request(app).post("/api/v1/auth/logout").set("Cookie",second.headers["set-cookie"][0].split(";")[0]).expect(204);
    await request(app).get("/api/v1/users/me").auth(second.body.accessToken,{type:"bearer"}).expect(401);
  },15000);
  it("rotates native credentials and revokes every session on logout-all",async()=>{
    const credentials={email:"mobile@example.test",password:"synthetic-password"};
    const clientHeader={"X-CareerForge-Client":"mobile"};
    await request(app).post("/api/v1/auth/register").send({...credentials,name:"Mobile"}).expect(201);
    const first=await request(app).post("/api/v1/auth/login").set(clientHeader).send(credentials).expect(200);
    const second=await request(app).post("/api/v1/auth/login").set(clientHeader).send(credentials).expect(200);
    expect(first.headers["set-cookie"]).toBeUndefined();
    const refreshed=await request(app).post("/api/v1/auth/refresh").set(clientHeader)
      .send({refreshToken:first.body.refreshToken}).expect(200);
    expect(refreshed.body.refreshToken).not.toBe(first.body.refreshToken);
    const access={Authorization:"Bearer "+refreshed.body.accessToken};
    const sessions=await request(app).get("/api/v1/users/me/sessions").set(access).expect(200);
    expect(sessions.body).toHaveLength(2);
    expect(sessions.body.filter((session:{current:boolean})=>session.current)).toHaveLength(1);
    await request(app).post("/api/v1/auth/logout-all").set(access).expect(204);
    await request(app).get("/api/v1/users/me").auth(second.body.accessToken,{type:"bearer"}).expect(401);
    await request(app).post("/api/v1/auth/refresh").set(clientHeader)
      .send({refreshToken:refreshed.body.refreshToken}).expect(401);
  },15000);
});
