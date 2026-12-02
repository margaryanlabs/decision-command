// Ephemeral storage compatible with the existing archive validator.
export type MobileSessionArchive=Pick<Storage,"getItem"|"setItem">;
export function createMobileSessionArchive(): MobileSessionArchive {
 const values=new Map<string,string>();
 return {getItem(key){return values.get(key)??null},setItem(key,value){values.set(key,value)}};
}
