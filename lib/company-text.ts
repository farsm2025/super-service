export function companyText(value:string){
  return value.replace(/info@super-service\.ch/gi,"info@superequipe.ch")
    .replace(/\bsuper(?:-|\s+)service\b/gi,"SuperEquipe");
}
