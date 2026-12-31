import { crearHandler } from './servidor.mjs';
Deno.serve(crearHandler({env:(nombre:string)=>Deno.env.get(nombre)}));
