// Bundle the real component with controlled auth/API boundaries. No live requests.
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(new URL('../web/package.json',import.meta.url));
const {build}=await import(pathToFileURL(require.resolve('vite')).href);
const {default:react}=await import(pathToFileURL(require.resolve('@vitejs/plugin-react')).href);
const web=fileURLToPath(new URL('../web/',import.meta.url));
const component=fileURLToPath(new URL('../web/src/components/MotiveV2Completion.tsx',import.meta.url)).replaceAll('\\','/');
const modules={
  auth:`import{createContext,useContext}from'react';export const AuthContext=createContext(null);export function useAuth(){const owner=useContext(AuthContext);return{isAuthenticated:!!owner,user:owner?{userId:owner,email:owner+'@qa.invalid'}:null};}`,
  api:`export function apiGet(url){return new Promise((resolve,reject)=>window.__qaRequests.push({owner:window.__qaOwner,url,resolve,reject}));}`,
  entry:`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{AuthContext}from'qa:auth';import{SinceYouWereAway}from${JSON.stringify(component)};
    function Harness(){const[owner,setOwner]=useState('A');window.__qaOwner=owner;return React.createElement(React.Fragment,null,
      ...['A','B','C'].map(id=>React.createElement('button',{key:id,onClick:()=>setOwner(id)},'Use '+id)),
      React.createElement('button',{onClick:()=>setOwner(null)},'Sign out fixture'),
      React.createElement(AuthContext.Provider,{value:owner},React.createElement(SinceYouWereAway)));}
    createRoot(document.getElementById('root')).render(React.createElement(Harness));`,
};
await build({configFile:false,root:web,logLevel:'warn',define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{
  outDir:fileURLToPath(new URL('../test-results/account-harness/',import.meta.url)),emptyOutDir:false,
  lib:{entry:'qa:entry',name:'ReturningBriefQA',formats:['iife'],fileName:()=> 'returning-account-harness.js'},
},plugins:[react(),{name:'controlled-boundaries',enforce:'pre',resolveId(source){
  if(source.endsWith('qa:entry'))return '\0qa:entry';
  if(source==='qa:auth'||source.endsWith('/hooks/useAuth'))return '\0qa:auth';
  if(source.endsWith('/lib/api'))return '\0qa:api';
},load(id){if(id.startsWith('\0qa:'))return modules[id.slice(4)];}}]});
