import {initializeApp} from "firebase/app";
import {getAuth,signInAnonymously} from "firebase/auth";
import {getFunctions,httpsCallable} from "firebase/functions";
const config={apiKey:"PASTE_API_KEY",authDomain:"PASTE_PROJECT_ID.firebaseapp.com",projectId:"PASTE_PROJECT_ID",appId:"PASTE_APP_ID"};
export const configured=!config.apiKey.startsWith("PASTE_");
let auth,functions;
if(configured){const app=initializeApp(config);auth=getAuth(app);functions=getFunctions(app);}
export async function login(){if(!configured)throw Error("Firebase config add karna baaki hai. README dekho.");if(!auth.currentUser)await signInAnonymously(auth);return auth.currentUser;}
export const api=(name,data={})=>httpsCallable(functions,name)(data).then(x=>x.data);
