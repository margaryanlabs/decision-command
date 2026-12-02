// Ephemeral storage compatible with the existing archive validator.
export function createMobileSessionArchive(): Pick<Storage,"getItem"|"setItem"> {
 const values=new Map<string,string>();
 return {getItem(key){return values.get(key)??null},setItem(key,value){values.set(key,value)}};
}
