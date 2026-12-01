export interface ArtworkItem {
    id: string;
    title: string;
    type: 'painting' | 'glass_frame' | 'sculpture' | 'installation';
    sizeTier: '10' | '30' | '50' | '100' | '120';
    width?: number;
    height?: number;
    depth?: number;
    weight?: number;
    details?: string;
    quantity: number;
    declaredValue: number; // in 만원 (10,000 KRW)
}

export type TripType = 'one_way' | 'round_trip' | 'consolidation';
export type Region = 'capital' | 'chungcheong' | 'jeolla' | 'gyeongsang' | 'gangwon_jeju';
export type ElevatorType = 'cargo' | 'passenger' | 'stairs';
export type PackagingOption = 'standard' | 'museum' | 'crate';
export type InstallationOption = 'none' | 'basic' | 'laser';

export interface LogisticsPricingConfig {
    local1Ton: number;
    local2_5Ton: number;
    localGangwonJeju1Ton: number;
    localGangwonJeju2_5Ton: number;
    interNear1Ton: number;
    interNear2_5Ton: number;
    interFar1Ton: number;
    interFar2_5Ton: number;
    interIsland1Ton: number;
    interIsland2_5Ton: number;
    roundTripDiscountRate: number;
    consolidationDiscountRate: number;
    laborOneWayPerPerson: number;
    laborRoundTripPerPerson: number;
    stairSurchargePerPerson: number;
    packagingMuseumPerPiece: number;
    packagingCratePerPiece: number;
    installBasicPerPiece: number;
    installLaserPerPiece: number;
    ladderTruckFee: number;
    insuranceRate: number;
    insuranceMinFee: number;
    insuranceMaxCoverage: number;
}

export const DEFAULT_LOGISTICS_CONFIG: LogisticsPricingConfig = {
    local1Ton: 280000,
    local2_5Ton: 420000,
    localGangwonJeju1Ton: 350000,
    localGangwonJeju2_5Ton: 500000,
    interNear1Ton: 380000,
    interNear2_5Ton: 550000,
    interFar1Ton: 490000,
    interFar2_5Ton: 680000,
    interIsland1Ton: 550000,
    interIsland2_5Ton: 750000,
    roundTripDiscountRate: 0.15,
    consolidationDiscountRate: 0.35,
    laborOneWayPerPerson: 200000,
    laborRoundTripPerPerson: 350000,
    stairSurchargePerPerson: 50000,
    packagingMuseumPerPiece: 35000,
    packagingCratePerPiece: 180000,
    installBasicPerPiece: 25000,
    installLaserPerPiece: 45000,
    ladderTruckFee: 150000,
    insuranceRate: 0.003,
    insuranceMinFee: 30000,
    insuranceMaxCoverage: 1_000_000_000,
};

export const REGION_LABELS: Record<Region, string> = {
    capital: '수도권 (서울/경기/인천)',
    chungcheong: '충청 · 대전 / 세종',
    jeolla: '전라 · 광주',
    gyeongsang: '경상 · 대구 / 부산',
    gangwon_jeju: '강원 · 도서산간',
};

export const ELEVATOR_LABELS: Record<ElevatorType, string> = {
    cargo: '화물 전용 EV (1층 포함)',
    passenger: '승객용 EV',
    stairs: '계단 이동 (손운반)',
};

export const TRIP_TYPE_LABELS: Record<TripType, string> = {
    one_way: '편도 (반입)',
    round_trip: '왕복 (반입+철수)',
    consolidation: '지방 정기 혼적',
};

export const PACKAGING_LABELS: Record<PackagingOption, string> = {
    standard: '기본 완충 포장',
    museum: '중성지 3중 특수 포장',
    crate: '맞춤 목재 크레이트',
};

export const INSTALLATION_LABELS: Record<InstallationOption, string> = {
    none: '단순 하차 및 인계',
    basic: '기본 와이어 시공',
    laser: '레이저 정밀 시공',
};

export type LogisticsPhotoCategory = 'site_survey' | 'artwork' | 'before_load' | 'after_install';

export const PHOTO_CATEGORY_LABELS: Record<LogisticsPhotoCategory, string> = {
    site_survey: '현장 실사 (통로·E/V)',
    artwork: '작품 참고 사진',
    before_load: '상차 전 상태(컨디션)',
    after_install: '설치·반입 완료',
};

export const ART_PACKING_MATERIAL_ITEMS = [
    '타이벡·중성지 롤',
    '에어캡(뽁뽁이) 롤',
    '작품 코너보호대(개)',
    '맞춤 목재 크레이트(개)',
    '무진동 보호 담요(장)',
    '고정 래칫 벨트(개)',
    '와이어·레일 후크 세트',
    '레이저 수평 레벨기',
    '면장갑·니트릴 장갑(켤레)',
    '이동용 돌리·카트(대)',
] as const;

export const ART_TYPE_LABELS: Record<string, string> = {
    painting: '평면 회화 (캔버스/판넬)',
    glass_frame: '유리 / 아크릴 액자',
    sculpture: '도자 · 입체 조각',
    installation: '대형 / 설치 미술',
};

export const SIZE_LABELS: Record<string, string> = {
    '10': '10호 이하 (~53cm)',
    '30': '30호 (~90cm)',
    '50': '50호 (~116cm)',
    '100': '100호 (~162cm)',
    '120': '120호 이상/초대형 (200cm+)',
};

export function formatKoreanCurrency(manwon: number): string {
    if (!manwon || isNaN(manwon) || manwon <= 0) return '0원';
    const eok = Math.floor(manwon / 10000);
    const restMan = manwon % 10000;
    if (eok > 0) {
        if (restMan > 0) {
            return `${eok.toLocaleString()}억 ${restMan.toLocaleString()}만 원`;
        }
        return `${eok.toLocaleString()}억 원`;
    }
    return `${manwon.toLocaleString()}만 원`;
}

export interface LogisticsQuoteInput {
    tripType: TripType;
    artworks: ArtworkItem[];
    originRegion: Region;
    destRegion: Region;
    originElevator: ElevatorType;
    destElevator: ElevatorType;
    ladderTruck: boolean;
    packaging: PackagingOption;
    installation: InstallationOption;
    insuranceEnabled: boolean;
}

export interface LogisticsQuoteResult {
    totalPieces: number;
    totalValueKRW: number;
    recommendedTruck: string;
    handlersCount: number;
    baseVehicleCost: number;
    laborCost: number;
    packagingCost: number;
    installCost: number;
    ladderCost: number;
    insuranceCost: number;
    subtotal: number;
    vat: number;
    totalWithVat: number;
    is2_5Ton: boolean;
    hasStairs: boolean;
    hasInstallation: boolean;
    maxCustomDimension: number;
    consolidationApplied: boolean;
}

export function calculateLogisticsQuote(
    input: LogisticsQuoteInput,
    rawConfig?: Partial<LogisticsPricingConfig>
): LogisticsQuoteResult {
    const cfg: LogisticsPricingConfig = { ...DEFAULT_LOGISTICS_CONFIG, ...(rawConfig || {}) };
    const {
        tripType,
        artworks,
        originRegion,
        destRegion,
        originElevator,
        destElevator,
        ladderTruck,
        packaging,
        installation,
        insuranceEnabled,
    } = input;

    const totalPieces = artworks.reduce((acc, a) => acc + (Number(a.quantity) || 1), 0);
    const totalValueKRW = artworks.reduce((acc, a) => acc + (Number(a.declaredValue) || 0) * 10000, 0);
    const hasInstallation = artworks.some((a) => a.type === 'installation');

    const sizeWeights: Record<string, number> = { '10': 10, '30': 30, '50': 50, '100': 100, '120': 150 };
    let maxCustomDimension = 0;
    let largePieceCount = 0;
    let totalSizePoints = 0;

    artworks.forEach((a) => {
        const qty = Number(a.quantity) || 1;
        const maxDim = Math.max(Number(a.width) || 0, Number(a.height) || 0, Number(a.depth) || 0);
        if (maxDim > maxCustomDimension) maxCustomDimension = maxDim;

        const isLarge =
            maxDim >= 160 ||
            a.sizeTier === '100' ||
            a.sizeTier === '120' ||
            a.type === 'sculpture' ||
            a.type === 'installation';
        if (isLarge) largePieceCount += qty;

        if (a.type === 'painting') {
            totalSizePoints += (sizeWeights[a.sizeTier] || 50) * qty;
        } else if (a.type === 'glass_frame') {
            const approx = maxDim >= 160 ? 150 : maxDim >= 120 ? 100 : maxDim >= 90 ? 50 : 30;
            totalSizePoints += approx * qty;
        } else if (a.type === 'sculpture') {
            totalSizePoints += (maxDim >= 120 ? 150 : 80) * qty;
        } else if (a.type === 'installation') {
            totalSizePoints += 150 * qty;
        }
    });

    const is2_5Ton =
        maxCustomDimension >= 160 ||
        totalSizePoints > 280 ||
        totalPieces > 12 ||
        largePieceCount >= 3 ||
        hasInstallation;
    const recommendedTruck = is2_5Ton ? '2.5톤 하이탑 무진동 특수탑차' : '1톤 하이탑 무진동 특수탑차';

    let handlersCount = 2;
    const hasStairs = originElevator === 'stairs' || destElevator === 'stairs';
    if (is2_5Ton || largePieceCount >= 2 || hasStairs || hasInstallation) {
        handlersCount = 3;
    }
    if (is2_5Ton && hasStairs && (largePieceCount >= 3 || hasInstallation)) {
        handlersCount = 4;
    }

    const isInterRegion = originRegion !== destRegion;
    let baseVehicleCost = is2_5Ton ? cfg.local2_5Ton : cfg.local1Ton;
    if (isInterRegion) {
        if (originRegion === 'gangwon_jeju' || destRegion === 'gangwon_jeju') {
            baseVehicleCost = is2_5Ton ? cfg.interIsland2_5Ton : cfg.interIsland1Ton;
        } else if (
            originRegion === 'gyeongsang' ||
            destRegion === 'gyeongsang' ||
            originRegion === 'jeolla' ||
            destRegion === 'jeolla'
        ) {
            baseVehicleCost = is2_5Ton ? cfg.interFar2_5Ton : cfg.interFar1Ton;
        } else {
            baseVehicleCost = is2_5Ton ? cfg.interNear2_5Ton : cfg.interNear1Ton;
        }
    } else if (originRegion === 'gangwon_jeju') {
        baseVehicleCost = is2_5Ton ? cfg.localGangwonJeju2_5Ton : cfg.localGangwonJeju1Ton;
    }

    const consolidationApplied = tripType === 'consolidation' && isInterRegion;
    if (tripType === 'round_trip') {
        baseVehicleCost = Math.round(baseVehicleCost * 2 * (1 - cfg.roundTripDiscountRate));
    } else if (consolidationApplied) {
        baseVehicleCost = Math.round(baseVehicleCost * (1 - cfg.consolidationDiscountRate));
    }

    const baseLaborPerPerson =
        tripType === 'round_trip' ? cfg.laborRoundTripPerPerson : cfg.laborOneWayPerPerson;
    let laborCost = handlersCount * baseLaborPerPerson;
    if (hasStairs) laborCost += handlersCount * cfg.stairSurchargePerPerson;

    let packagingCost = 0;
    if (packaging === 'museum') packagingCost = totalPieces * cfg.packagingMuseumPerPiece;
    else if (packaging === 'crate') packagingCost = totalPieces * cfg.packagingCratePerPiece;

    let installCost = 0;
    if (installation === 'basic') installCost = totalPieces * cfg.installBasicPerPiece;
    else if (installation === 'laser') installCost = totalPieces * cfg.installLaserPerPiece;

    const ladderCost = ladderTruck ? cfg.ladderTruckFee : 0;

    let insuranceCost = 0;
    if (insuranceEnabled && totalValueKRW > 0) {
        const insurableValue = Math.min(totalValueKRW, cfg.insuranceMaxCoverage);
        insuranceCost = Math.round(insurableValue * cfg.insuranceRate);
        if (insuranceCost < cfg.insuranceMinFee) insuranceCost = cfg.insuranceMinFee;
    }

    const subtotal = baseVehicleCost + laborCost + packagingCost + installCost + ladderCost + insuranceCost;
    const vat = Math.round(subtotal * 0.1);
    const totalWithVat = subtotal + vat;

    return {
        totalPieces,
        totalValueKRW,
        recommendedTruck,
        handlersCount,
        baseVehicleCost,
        laborCost,
        packagingCost,
        installCost,
        ladderCost,
        insuranceCost,
        subtotal,
        vat,
        totalWithVat,
        is2_5Ton,
        hasStairs,
        hasInstallation,
        maxCustomDimension,
        consolidationApplied,
    };
}
