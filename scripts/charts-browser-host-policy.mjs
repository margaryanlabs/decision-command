// Only attempt a host-library repair for a demonstrated loader error on Vercel AL2023.
export function browserLibraryRepair({platform,vercel,osRelease,diagnostic,uid}) {
  if(platform!=="linux" || vercel!=="1" || !/^ID="?amzn"?$/m.test(osRelease) ||
     !/^VERSION_ID="?2023"?$/m.test(osRelease) ||
     !/error while loading shared libraries|libnspr4\.so|libnss3\.so|Host system is missing dependencies/i.test(diagnostic))
    return null;
  const args=["-y","install","nspr","nss","nss-util","nss-softokn","alsa-lib","mesa-libgbm","libXdamage","libxkbcommon","at-spi2-atk","atk","cups-libs","pango"];
  return uid===0?{command:"dnf",args}:{command:"sudo",args:["-n","dnf",...args]};
}
