import { NextResponse } from 'next/server';
import { checkAdminSession } from '@/lib/admin-guard';

// Guards /admin/*: only staff get the admin pages. The API checks the token (R3);
// every /admin API endpoint also enforces IsStaffUser on its own.
export async function proxy(request) {
    const { pathname, search } = request.nextUrl;

    // Sign-in and sign-up live under /admin but are public.
    if (pathname.startsWith('/admin/login') || pathname.startsWith('/admin/register')) {
        return NextResponse.next();
    }

    const token = request.cookies.get('admin_session')?.value;
    const result = await checkAdminSession(token);

    if (result === 'staff') return NextResponse.next();

    if (result === 'not-staff') {
        return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    // Signed out or the token expired. The sign-in page refreshes the session if it can
    // and offers "Open the admin" to come back here.
    const loginUrl = new URL('/admin/login', request.url);
    loginUrl.searchParams.set('from', pathname + search);
    return NextResponse.redirect(loginUrl);
}

export const config = {
    matcher: ['/admin/:path*'],
};
