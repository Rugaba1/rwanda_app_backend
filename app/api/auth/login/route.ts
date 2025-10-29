import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { generateTokens } from '@/lib/auth';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  device: z.object({
    physicalAddress: z.string(),
    manufacturer: z.string(),
    model: z.string(),
    name: z.string(),
  }).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, device } = loginSchema.parse(body);
    
    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        role: true,
        userPermissions: {
          include: {
            permission: true,
          },
        },
      },
    });
    
    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'Invalid credentials or account inactive' },
        { status: 401 }
      );
    }
    
    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }
    
    // Track login attempt
    await prisma.loginAttempts.create({
      data: {
        userId: user.id,
        attemptType: 'login',
        success: true,
        ipAddress: request.ip || 'unknown',
        device: device ? {
          connectOrCreate: {
            where: { physicalAddress: device.physicalAddress },
            create: {
              physicalAddress: device.physicalAddress,
              manufacturer: device.manufacturer,
              model: device.model,
              name: device.name,
              userId: user.id,
            },
          },
        } : undefined,
      },
    });
    
    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });
    
    // Generate tokens
    const permissions = user.userPermissions.map(up => up.permission.permissionName);
    const tokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role.roleName,
      permissions,
    };
    
    const { accessToken, refreshToken } = await generateTokens(tokenPayload);
    
    // Set cookies
    const cookieStore = await cookies();
    cookieStore.set('access_token', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60, // 15 minutes
    });
    
    cookieStore.set('refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });
    
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role.roleName,
        permissions,
      },
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input', details: error.errors },
        { status: 400 }
      );
    }
    
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}