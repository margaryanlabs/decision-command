import {createFileRoute} from "@tanstack/react-router";
import {VetoCommunityModeration} from "@/components/charts/veto-community-moderation";

// The UI is discoverable only by URL; the database RPC checks a private
// moderator roster before releasing any reports or allowing any action.
export const Route=createFileRoute("/community/moderation")({
  head:()=>({meta:[
    {title:"VETO Community — Trust & Safety"},
    {name:"robots",content:"noindex,nofollow,noarchive"},
    {name:"description",content:"Private VETO Community moderation interface."},
  ]}),
  component:VetoCommunityModeration,
});
