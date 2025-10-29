import { NextRequest, NextResponse } from 'next/server';
import { withPermission } from '@/lib/middleware/withPermission';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const getDashboardHandler = withPermission(PERMISSIONS.ANALYTICS_VIEW)(
  async (req, { user }) => {
    try {
      const { searchParams } = new URL(req.url);
      const period = searchParams.get('period') || '30'; // days
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(period));

      // Get statistics
      const [
        totalUsers,
        activeUsers,
        totalPdfs,
        totalTests,
        totalSubscriptions,
        recentLogins,
        userGrowth,
        testAttempts,
        popularPdfs,
      ] = await Promise.all([
        // Total users
        prisma.user.count(),
        
        // Active users (logged in within period)
        prisma.user.count({
          where: {
            lastLogin: {
              gte: startDate
            }
          }
        }),
        
        // Total PDFs
        prisma.pdfFile.count(),
        
        // Total tests
        prisma.test.count(),
        
        // Active subscriptions
        prisma.userSubscription.count(),
        
        // Recent login attempts
        prisma.loginAttempts.count({
          where: {
            createdAt: {
              gte: startDate
            }
          }
        }),
        
        // User growth by day
        prisma.$queryRaw`
          SELECT DATE(created_at) as date, COUNT(*) as count
          FROM users
          WHERE created_at >= ${startDate}
          GROUP BY DATE(created_at)
          ORDER BY date DESC
        `,
        
        // Test attempts statistics
        prisma.testAttempt.groupBy({
          by: ['status'],
          _count: true,
          where: {
            createdAt: {
              gte: startDate
            }
          }
        }),
        
        // Most popular PDFs
        prisma.pdfFile.findMany({
          take: 10,
          select: {
            id: true,
            title: true,
            _count: {
              select: {
                readingSessions: true,
                bookmarks: true,
              }
            }
          },
          orderBy: {
            readingSessions: {
              _count: 'desc'
            }
          }
        }),
      ]);

      // Revenue statistics
      const revenueStats = await prisma.transaction.aggregate({
        where: {
          paid: true,
          createdAt: {
            gte: startDate
          }
        },
        _sum: {
          // You'll need to add amount field to Transaction model
        },
        _count: true,
      });

      return NextResponse.json({
        success: true,
        data: {
          overview: {
            totalUsers,
            activeUsers,
            totalPdfs,
            totalTests,
            totalSubscriptions,
            recentLogins,
          },
          userGrowth,
          testAttempts,
          popularPdfs,
          revenue: {
            total: revenueStats._sum || 0,
            transactions: revenueStats._count,
          }
        }
      });
    } catch (error) {
      console.error('Dashboard analytics error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  }
);

export const GET = getDashboardHandler;
