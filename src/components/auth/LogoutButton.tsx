'use client';

import { signOut } from 'next-auth/react';
import { LogOut } from 'lucide-react';

interface LogoutButtonProps {
    callbackUrl?: string;
    className?: string;
}

export default function LogoutButton({ callbackUrl = '/', className }: LogoutButtonProps) {
    return (
        <button
            type="button"
            onClick={() => signOut({ callbackUrl })}
            className={
                className ||
                'inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-gray-200 text-xs font-bold text-gray-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors'
            }
        >
            <LogOut className="w-4 h-4" />
            로그아웃
        </button>
    );
}
