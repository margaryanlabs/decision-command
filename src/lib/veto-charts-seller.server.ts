import {CHARTS_BILLING_POLICY_REVISION,CHARTS_PAYMENT_SUPPORT,type PublishedChartsSeller} from "../domain/veto-charts-commerce.ts";

type SellerEnvironment=Readonly<Record<string,string|undefined>>;

export function chartsApprovedSaleCountries(env:SellerEnvironment):string[]{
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
