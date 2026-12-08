import { Schema, model } from "mongoose";
export const User = model("User", new Schema({
  email: {type:String,required:true,unique:true},
  name: {type:String,required:true}, desiredRole:{type:String,default:""},
  passwordHash:{type:String,required:true,select:false}
}, {timestamps:true}));
const session = new Schema({
  _id:{type:String,required:true}, userId:{type:Schema.Types.ObjectId,required:true,index:true},
  nonceHash:{type:String,required:true}, expiresAt:{type:Date,required:true},
  revoked:{type:Boolean,default:false}
},{timestamps:true});
session.index({expiresAt:1},{expireAfterSeconds:0});
export const Session = model("Session",session);
