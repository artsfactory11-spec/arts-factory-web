export const dynamic = 'force-dynamic';

import PartnerDashboard from "@/components/partner/PartnerDashboard";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { fetchPartnerDashboardStats } from "@/lib/queries";
import { authOptions } from "@/lib/auth";

export default async function PartnerPage() {
    const session = await getServerSession(authOptions);

    if (!session?.user || (session.user.role !== 'partner' && session.user.role !== 'admin')) {
        redirect('/partner/login');
    }

    const stats = await fetchPartnerDashboardStats(session.user.id);

    return (
        <PartnerDashboard
            partnerName={session.user.name || 'Artist'}
            partnerId={session.user.id}
            stats={stats}
        />
    );
}
