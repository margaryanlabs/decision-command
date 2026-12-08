export type HelixResearchHostStatus = Readonly<{phase:string;sourceReady:boolean;productionAuthorized:false;paperAuthorized:false;liveAuthorized:false}>;
export type HelixResearchHost = Readonly<{start():HelixResearchHostStatus;handle(request:Request):Promise<Response>;stop():Promise<HelixResearchHostStatus>;status():HelixResearchHostStatus}>;
export function createHelixResearchHost(options:{env:Record<string,string|undefined>;verifyUser:(request:Request)=>Promise<{id:string}|null>}):HelixResearchHost;
