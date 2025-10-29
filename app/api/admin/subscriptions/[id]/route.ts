import { NextRequest, NextResponse } from 'next/server';
import { withPermission } from '@/lib/middleware/withPermission';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const prisma = new PrismaClient();

const updatePlanSchema = z.object({
  planName: z.string().optional(),
  amount: z.number().positive().optional(),
  duration: z.number().positive().optional(),
});

const updatePlanHandler = withPermission(PERMISSIONS.SUBSCRIPTION_MANAGE)(
  async (req, { params, user }) => {
    try {
      const planId = parseInt(params.id);
      const body = await req.json();
      const validated = updatePlanSchema.parse(body);

      const plan = await prisma.subscriptionPlan.update({
        where: { id: planId },
        data: validated,
      });

      // Log activity
      await prisma.userActivity.create({
        data: {
          activityType: 'SUBSCRIPTION_PLAN_UPDATE',
          description: `Subscription plan "${plan.planName}" updated`,
          userId: user.userId,
        }
      });

      return NextResponse.json({
        success: true,
        data: plan
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.errors },
          { status: 400 }
        );
      }
      console.error('Update plan error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  }
);

export const PATCH = updatePlanHandler;
