import {CHARTS_BILLING_POLICY_REVISION,CHARTS_PAYMENT_SUPPORT,type PublishedChartsSeller} from "../domain/veto-charts-commerce.ts";

type SellerEnvironment=Readonly<Record<string,string|undefined>>;

/** Complete ISO 3166-1 alpha-2 catalogue. A global merchant launch no longer
 * imposes a private VETO country allowlist; the payment provider still retains
 * its independent eligibility, compliance and settlement authority. */
const ALL_ISO_BUYER_COUNTRIES="AD,AE,AF,AG,AI,AL,AM,AO,AQ,AR,AS,AT,AU,AW,AX,AZ,BA,BB,BD,BE,BF,BG,BH,BI,BJ,BL,BM,BN,BO,BQ,BR,BS,BT,BV,BW,BY,BZ,CA,CC,CD,CF,CG,CH,CI,CK,CL,CM,CN,CO,CR,CU,CV,CW,CX,CY,CZ,DE,DJ,DK,DM,DO,DZ,EC,EE,EG,EH,ER,ES,ET,FI,FJ,FK,FM,FO,FR,GA,GB,GD,GE,GF,GG,GH,GI,GL,GM,GN,GP,GQ,GR,GS,GT,GU,GW,GY,HK,HM,HN,HR,HT,HU,ID,IE,IL,IM,IN,IO,IQ,IR,IS,IT,JE,JM,JO,JP,KE,KG,KH,KI,KM,KN,KP,KR,KW,KY,KZ,LA,LB,LC,LI,LK,LR,LS,LT,LU,LV,LY,MA,MC,MD,ME,MF,MG,MH,MK,ML,MM,MN,MO,MP,MQ,MR,MS,MT,MU,MV,MW,MX,MY,MZ,NA,NC,NE,NF,NG,NI,NL,NO,NP,NR,NU,NZ,OM,PA,PE,PF,PG,PH,PK,PL,PM,PN,PR,PS,PT,PW,PY,QA,RE,RO,RS,RU,RW,SA,SB,SC,SD,SE,SG,SH,SI,SJ,SK,SL,SM,SN,SO,SR,SS,ST,SV,SX,SY,SZ,TC,TD,TF,TG,TH,TJ,TK,TL,TM,TN,TO,TR,TT,TV,TW,TZ,UA,UG,UM,US,UY,UZ,VA,VC,VE,VG,VI,VN,VU,WF,WS,YE,YT,ZA,ZM,ZW".split(",");

export function chartsApprovedSaleCountries(env:SellerEnvironment):string[]{
 if(env["VETO_CHARTS_GLOBAL_CHECKOUT_ENABLED"]==="true")return [...ALL_ISO_BUYER_COUNTRIES];
 const countries=(env["VETO_CHARTS_APPROVED_SALE_COUNTRIES"]??"").split(",").map(country=>country.trim());
 return countries.every(country=>/^[A-Z]{2}$/.test(country))?[...new Set(countries)]:[];
}

export function readPublishedChartsSeller(env:SellerEnvironment):PublishedChartsSeller|null{
 if(env["VETO_CHARTS_SELLER_POLICY_APPROVED"]!==CHARTS_BILLING_POLICY_REVISION)return null;
 const name=env["VETO_CHARTS_SELLER_LEGAL_NAME"]?.trim();
 const country=env["VETO_CHARTS_SELLER_COUNTRY"]?.trim();
 const type=env["VETO_CHARTS_SELLER_TYPE"];
 const mode=env["VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE"];
 // The approved display address is independent of private merchant/KYC data.
 const publicAddress=env["VETO_CHARTS_SELLER_APPROVED_PUBLIC_ADDRESS"]?.trim();
 const registration=env["VETO_CHARTS_SELLER_PUBLIC_REGISTRATION"]?.trim();
 if(!name||name.length>160||!country||!/^[A-Z]{2}$/.test(country)||
  (type!=="individual"&&type!=="company"))return null;
 if((mode!=="approved-address"&&mode!=="no-address-required")||
  (mode==="approved-address"&&(!publicAddress||publicAddress.length>250))||
  (mode==="no-address-required"&&publicAddress))return null;
 if(type==="company"&&(!registration||registration.length>120))return null;
 return {name,country,type,contact:CHARTS_PAYMENT_SUPPORT,
  address:mode==="approved-address"?publicAddress??null:null,
  registration:type==="company"?registration??null:null};
}
