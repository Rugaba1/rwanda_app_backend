import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/jwt';
import { hasPermission } from '@/lib/auth/permissions';
import { AuthenticatedHandler } from './withAuth';

export function withPermission(requiredPermissions: string | string[]) {
  return function (handler: AuthenticatedHandler) {
    return async (req: NextRequest, context: { params: any }) => {
      const user = await getCurrentUser(req);
      
      if (!user) {
        return NextResponse.json(
          { error: 'Unauthorized', message: 'Authentication required' },
          { status: 401 }
        );
      }
      
      if (!hasPermission(user.permissions, requiredPermissions)) {
        return NextResponse.json(
          { error: 'Forbidden', message: 'Insufficient permissions' },
          { status: 403 }
        );
      }
      
      return handler(req, { ...context, user });
    };
  };
}