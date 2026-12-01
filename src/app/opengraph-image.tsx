import { ImageResponse } from 'next/og';

export const alt = 'ARTS FACTORY | Premium Art Curation & Fine Art Logistics';
export const size = {
    width: 1200,
    height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '72px 84px',
                    backgroundColor: '#121212',
                    color: '#F4F1EE',
                    border: '2px solid rgba(197, 160, 89, 0.35)',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <div
                        style={{
                            fontSize: 22,
                            letterSpacing: 8,
                            color: '#C5A059',
                            fontWeight: 700,
                        }}
                    >
                        CURATION · RENTAL · LOGISTICS
                    </div>
                    <div
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: 14,
                            border: '1.5px solid #C5A059',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 24,
                            fontWeight: 700,
                            color: '#F4F1EE',
                        }}
                    >
                        AF
                    </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div
                        style={{
                            fontSize: 82,
                            fontWeight: 700,
                            letterSpacing: -2,
                            lineHeight: 1.05,
                            color: '#FFFFFF',
                        }}
                    >
                        ARTS FACTORY
                    </div>
                    <div
                        style={{
                            fontSize: 30,
                            color: '#D6D3CD',
                            lineHeight: 1.4,
                        }}
                    >
                        현대 미술 원화 큐레이션 · 기업 렌탈 · 무진동 전문 아트 물류
                    </div>
                </div>

                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderTop: '1px solid rgba(255,255,255,0.12)',
                        paddingTop: 24,
                        fontSize: 20,
                        color: '#A8A29E',
                    }}
                >
                    <span>artsfactory.co.kr</span>
                    <span style={{ color: '#C5A059' }}>예술공장 · (주)아츠팩토리</span>
                </div>
            </div>
        ),
        { ...size }
    );
}
