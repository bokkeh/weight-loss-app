import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

const team = "alex-terrys-projects-d07f6914";
const issuer = `https://oidc.vercel.com/${team}`;
const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks`));

// No browser login, query parameter or other deployment can select an account.
export async function isPaceRequest(header: string | null, getKey: JWTVerifyGetKey = keys, purpose: "read" | "log" | "photo" = "read") {
  const token = header?.match(/^Bearer ([\w.-]+)$/i)?.[1];
  if (!token || token.length > 8192) return false;
  try {
    const { payload } = await jwtVerify(token, getKey, {
      issuer,
      algorithms: ["RS256"],
      audience: "https://weightloss-gamma.vercel.app/api/pace/v1" + (purpose === "read" ? "" : "/" + purpose),
      subject: `owner:${team}:project:alexterry-co:environment:production`,
      requiredClaims: ["exp", "iat"],
    });
    return payload.owner_id === "team_gUXnKcbwId5ErCX2Amglspza"
      && payload.project_id === "prj_VPD5AaCDZcx6cAKjauQ1GXI7qEJX"
      && payload.environment === "production";
  } catch {
    return false;
  }
}
