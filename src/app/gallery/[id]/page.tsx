import { permanentRedirect } from "next/navigation";

interface Props {
    params: Promise<{ id: string }>;
}

export default async function LegacyGalleryArtworkRedirect({ params }: Props) {
    const { id } = await params;
    permanentRedirect(`/artwork/${id}`);
}
