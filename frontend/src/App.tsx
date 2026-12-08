import { useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { login,register,profile } from "@careerforge/validation";
import { api,remember,explain } from "./services/api";

function Brand() {
  return <span className="brand"><i aria-hidden="true">↗</i> CareerForge <small>AI</small></span>;
}
function Account({create}:{create:boolean}) {
  const navigate=useNavigate();
  const client=useQueryClient();
  const form=useForm<{name:string,email:string,password:string}>();
  const [error,setError]=useState("");
  const [registered,setRegistered]=useState(false);
  async function submit(values:{name:string,email:string,password:string}) {
    const parsed=create?register.safeParse(values):login.safeParse({email:values.email,password:values.password});
    if(!parsed.success){setError(parsed.error.issues[0].message);return;}
    setError("");
    try {
      if(create){await api.post("/auth/register",parsed.data);setRegistered(true);return;}
      const {data}=await api.post("/auth/login",parsed.data);
      client.clear();
      remember(data.accessToken);navigate("/workspace");
    } catch(e){setError(explain(e));}
  }
  return <main className="account"><aside><Brand/><div className="art" aria-hidden="true"><b/><b/><b/><b/><b/></div><div className="tagline">Build Skills.<br/>Ace Interviews.<br/><em>Accelerate Your Career.</em></div></aside>
  <section className="panel">{registered?<div><h1>Account created.</h1><p>You can now sign in to your workspace.</p><Link to="/login">Continue to sign in →</Link></div>:<form onSubmit={form.handleSubmit(submit)}>
  <h1>{create?"Create an account":"Welcome back."}</h1><p>{create?"Set up your CareerForge workspace.":"Sign in to your career workspace."}</p>
  {create&&<label>Full name<input autoComplete="name" maxLength={80} required {...form.register("name")}/></label>}
  <label>Email address<input type="email" autoComplete="email" required {...form.register("email")}/></label>
  <label>Password<input type="password" minLength={create?12:1} autoComplete={create?"new-password":"current-password"} required {...form.register("password")}/></label>
  {create&&<small>Use at least 12 characters.</small>}{error&&<p role="alert">{error}</p>}
  <button disabled={form.formState.isSubmitting}>{form.formState.isSubmitting?"Please wait…":create?"Create account →":"Sign in →"}</button>
  <p>{create?"Already have an account?":"New to CareerForge?"} <Link to={create?"/login":"/register"}>{create?"Sign in":"Create an account"}</Link></p></form>}</section></main>;
}
type Profile={name:string,email:string,desiredRole:string};
function Workspace() {
  const client=useQueryClient(),navigate=useNavigate();
  const query=useQuery({queryKey:["profile"],queryFn:async()=>(await api.get<Profile>("/users/me")).data});
  const [status,setStatus]=useState("");
  if(query.isPending)return <main className="workspace">Loading workspace…</main>;
  if(query.error){
    if(axios.isAxiosError(query.error)&&query.error.response?.status===401)return <Navigate to="/login" replace/>;
    return <main className="workspace"><p role="alert">{explain(query.error)}</p><button onClick={()=>query.refetch()}>Retry</button></main>;
  }
  return <main className="workspace"><header><Brand/><button className="secondary" onClick={async()=>{
    try{await api.post("/auth/logout");remember("");client.clear();navigate("/login",{replace:true});}catch(e){setStatus(explain(e));}
  }}>Sign out</button></header><section><h1>Your career profile</h1><p>{query.data?.email}</p>
  <form onSubmit={async event=>{
    event.preventDefault();
    const parsed=profile.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if(!parsed.success){setStatus(parsed.error.issues[0].message);return;}
    try{const {data}=await api.patch("/users/me",parsed.data);client.setQueryData(["profile"],data);setStatus("Profile saved.");}catch(e){setStatus(explain(e));}
  }}><label>Full name<input name="name" required maxLength={80} defaultValue={query.data?.name}/></label>
  <label>Desired role<input name="desiredRole" maxLength={100} defaultValue={query.data?.desiredRole}/></label><button>Save profile</button></form><p role="status">{status}</p></section></main>;
}
export function App(){return <Routes><Route path="/login" element={<Account key="login" create={false}/>}/><Route path="/register" element={<Account key="register" create/>}/><Route path="/workspace" element={<Workspace/>}/><Route path="*" element={<Navigate to="/workspace" replace/>}/></Routes>;}
