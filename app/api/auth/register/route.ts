import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { date, z } from 'zod';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const loginSchema = z.object({
    firstName: z.string().nonoptional(),
    middleware: z.string().optional(),
    lastName: z.string().nonoptional(),
    dob: z.string(),
    phoneNumber: z.string(),
    isActive: z.boolean().default(true),
    profilePicture: z.string().optional(),
    email: z.email().nonoptional(),
    password: z.string().min(6),
    roleId: z.number().default(1),
    languageid: z.number().default(1),
    address: z.object({
        village: z.string(),
        cell: z.string(),
        sector: z.string(),
        district: z.string(),
        province: z.string()
    }),
    timezoneId: z.number().default(1),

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
        const { firstName, middleware, lastName, dob, phoneNumber, isActive, profilePicture, email, password, roleId, languageid, address, timezoneId, device } = loginSchema.parse(body);
        const userAddress = { ...body.address }
        const userDevice = { ...body.device }
        delete body["address"]
        delete body["device"]
        const hashedPwd = await bcrypt.hash(password, await bcrypt.genSalt())
        // Check if user already exist

        const existingUser = await prisma.user.findUnique({
            where: {
                email
            }
        })

        if (existingUser)
            return NextResponse.json({
                "success": false,
                "message": "User with that email already exists"
            }, { status: 409 })

        const user = await prisma.user.create({ data: { ...body, password: hashedPwd, dob: new Date(dob) } })
        await prisma.address.create({
            data: {
                userId: user.id,
                ...userAddress
            }
        })

        await prisma.device.create({
            data: {
                userId: user.id,
                ...userDevice
            }
        })

        return NextResponse.json({
            "success": true,
            "message": "New user account created successfully!"
        }, {
            status: 200
        })


    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Invalid input', details: error.issues },
                { status: 400 }
            );
        }

        console.error('Registration error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}