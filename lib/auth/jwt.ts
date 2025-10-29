import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

const secret = new TextEncoder().encode(process.env.JWT_SECRET!);
const issuer = process.env.JWT_ISSUER || 'your-app';
const audience = process.env.JWT_AUDIENCE || 'your-app-users';

export interface JWTPayload {
  userId: number;
  email: string;
  roleId: number;
  permissions: string[];
  iat?: number;
  exp?: number;
}

export async function signToken(payload: JWTPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime('7d')
    .sign(secret);
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const verified = await jwtVerify(token, secret, {
      issuer,
      audience,
    });
    return verified.payload as unknown as JWTPayload;
  } catch {
    return null;
  }
}

export async function getTokenFromRequest(req: NextRequest): Promise<string | null> {
  // Check Authorization header
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  
  // Check cookies
  const cookieStore = cookies();
  const token = (await cookieStore).get('auth_token');
  return token?.value || null;
}

export async function getCurrentUser(req: NextRequest): Promise<JWTPayload | null> {
  const token = await getTokenFromRequest(req);
  if (!token) return null;
  return verifyToken(token);
}