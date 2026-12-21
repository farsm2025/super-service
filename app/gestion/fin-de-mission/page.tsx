import type {Metadata} from "next";
import {FinDeMissionForm} from "./form";

export const metadata:Metadata={
  title:"Fin de mission – SuperEquipe",
  robots:{index:false,follow:false},
};

export default function FinDeMissionPage(){
  return <FinDeMissionForm/>;
}
