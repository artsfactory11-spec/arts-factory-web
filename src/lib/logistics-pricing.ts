export type FrameMaterial = 'none' | 'frame_only' | 'acrylic' | 'glass';

export interface ArtworkItem {
    id: string;
    title: string;
    type: 'painting' | 'glass_frame' | 'sculpture' | 'installation';
    frameMaterial?: FrameMaterial;
    sizeTier: '10' | '30' | '50' | '100' | '120';
    width?: number;
    height?: number;
    depth?: number;
    weight?: number;
    details?: string;
    photos?: string[]; // Optional WebP URLs attached per artwork (max 3)
    quantity: number;
    declaredValue: number; // in 만원 (10,000 KRW)
}

export type TripType = 'one_way' | 'round_trip' | 'consolidation';
export type Region = 'capital' | 'chungcheong' | 'jeolla' | 'gyeongsang' | 'gangwon_jeju';
export type ElevatorType = 'cargo' | 'passenger' | 'stairs';
export type PackagingOption = 'standard' | 'museum' | 'crate';
export type InstallationOption = 'none' | 'basic' | 'laser';
export type ServiceScope = 'transport_only' | 'transport_and_dp';
export type ServicePackage = 'basic_transport' | 'transport_dp' | 'regional_shuttle' | 'crate_storage';
export type CustomerSegment = 'association' | 'public_b2g' | 'gallery_fair' | 'rental_internal';
export type LogisticsIntakeType = 'quick_consult' | 'calculator' | 'field_survey';
export type SurveyWallType = 'gypsum' | 'plywood' | 'concrete' | 'partition' | 'other';

export interface PartnerVehicleItem {
    id: string;
    region: Region;
    companyName: string;
    driverName: string;
    phone: string;
    vehicleSpec: string;
    isAirRide: boolean;
    baseRateNote?: string;
    memo?: string;
}

export interface LogisticsCustomLineItem {
    id: string;
    label: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    note?: string;
}

export interface LogisticsB2GDocs {
    comparison_quote?: boolean;
    business_license?: boolean;
    bank_copy?: boolean;
    insurance_cert?: boolean;
    pre_registration?: boolean;
}

export interface LogisticsSiteSurvey {
    surveyed_at?: string;
    surveyed_by?: string;
    origin_floor?: string;
    origin_ev_width_cm?: number;
    origin_ev_depth_cm?: number;
    origin_ev_height_cm?: number;
    origin_ev_load_kg?: number;
    origin_door_width_cm?: number;
    origin_dock_height_m?: number;
    origin_stair_note?: string;
    dest_floor?: string;
    dest_ev_width_cm?: number;
    dest_ev_depth_cm?: number;
    dest_ev_height_cm?: number;
    dest_ev_load_kg?: number;
    dest_door_width_cm?: number;
    dest_dock_height_m?: number;
    dest_wall_type?: SurveyWallType;
    dest_stair_note?: string;
    ladder_accessible?: boolean;
    night_or_weekend?: boolean;
    overnight_trip?: boolean;
    partner_vehicle_needed?: boolean;
    survey_memo?: string;
}

export interface LogisticsCostSettlement {
    labor_cost: number;
    fuel_toll_cost: number;
    lodging_meal_cost: number;
    material_cost: number;
    partner_vehicle_cost: number;
    misc_cost: number;
    total_direct_cost: number;
    net_profit_to_corp: number;
    settled?: boolean;
    settled_at?: string;
    settlement_note?: string;
}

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
    // 2차 개정판 유연 단가 · 출장 실비 · 월 고정비 · 면허 자본금 목표
    glassFrameSurchargePerPiece: number;
    acrylicFrameSurchargePerPiece: number;
    dpMinHandlers: number;
    shuttlePricePerPerson: number;
    lodgingPerNight2Rooms: number;
    mealPerPersonPerDay: number;
    monthlyInsuranceFee: number;
    monthlyMaintenanceReserve: number;
    monthlyItMarketingFee: number;
    monthlyAdminReserve: number;
    licenseCapitalTarget: number;
    initialCapitalBalance: number;
}

export const DEFAULT_LOGISTICS_CONSULT_PHONE = '062-224-0801';

export function formatTelHref(phone?: string | null): string {
    const raw = (phone || DEFAULT_LOGISTICS_CONSULT_PHONE).trim();
    const cleaned = raw.replace(/\./g, '-').replace(/[^0-9+\-]/g, '');
    return cleaned || DEFAULT_LOGISTICS_CONSULT_PHONE;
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
    glassFrameSurchargePerPiece: 10000,
    acrylicFrameSurchargePerPiece: 5000,
    dpMinHandlers: 3,
    shuttlePricePerPerson: 250000,
    lodgingPerNight2Rooms: 100000,
    mealPerPersonPerDay: 30000,
    monthlyInsuranceFee: 500000,
    monthlyMaintenanceReserve: 300000,
    monthlyItMarketingFee: 500000,
    monthlyAdminReserve: 500000,
    licenseCapitalTarget: 100_000_000,
    initialCapitalBalance: 0,
};

export const FRAME_MATERIAL_LABELS: Record<FrameMaterial, string> = {
    none: '무액자 (캔버스/판넬)',
    frame_only: '프레임만 (무유리)',
    acrylic: '아크릴 액자',
    glass: '유리 액자 (파손주의)',
};

export const SERVICE_PACKAGE_LABELS: Record<ServicePackage, string> = {
    basic_transport: '베이직 아트 운송 (운송 단독)',
    transport_dp: '전시 운송 + 설치(DP · 3인 1조)',
    regional_shuttle: '지방 정기 혼적 셔틀',
    crate_storage: '특수 크레이트 & 보관',
};

export const CUSTOMER_SEGMENT_LABELS: Record<CustomerSegment, string> = {
    association: '작가협회 · 연합회 · 개인전',
    public_b2g: '공공기관 · 관공서 (B2G)',
    gallery_fair: '갤러리 · 아트페어 · 미대졸전',
    rental_internal: '예술공장 렌탈 · 컬렉터',
};

export const INTAKE_TYPE_LABELS: Record<LogisticsIntakeType, string> = {
    quick_consult: '간편 상담',
    calculator: '자동 견적',
    field_survey: '현장 실사',
};

export const WALL_TYPE_LABELS: Record<SurveyWallType, string> = {
    gypsum: '석고보드',
    plywood: '합판 / 목재 가벽',
    concrete: '콘크리트 / 조적벽',
    partition: '전시 이동식 파티션',
    other: '기타 (유리·철재 등)',
};

export const B2G_DOC_LABELS: Record<keyof LogisticsB2GDocs, string> = {
    comparison_quote: '제출용 비교견적서',
    business_license: '사업자등록증 사본',
    bank_copy: '법인 통장사본',
    insurance_cert: '적하특약보험 증권',
    pre_registration: '차량·인원 사전등록',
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
    serviceScope?: ServiceScope;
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
        serviceScope,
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

    const effectiveInstallation: InstallationOption =
        serviceScope === 'transport_only' ? 'none' : installation;
    const isDpRequested = serviceScope === 'transport_and_dp' || effectiveInstallation !== 'none';

    const totalPieces = artworks.reduce((acc, a) => acc + (Number(a.quantity) || 1), 0);
    const totalValueKRW = artworks.reduce((acc, a) => acc + (Number(a.declaredValue) || 0) * 10000, 0);
    const hasInstallation = artworks.some((a) => a.type === 'installation');

    const sizeWeights: Record<string, number> = { '10': 10, '30': 30, '50': 50, '100': 100, '120': 150 };
    let maxCustomDimension = 0;
    let largePieceCount = 0;
    let totalSizePoints = 0;
    let frameSurcharge = 0;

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

        if (a.type === 'painting' || a.type === 'glass_frame') {
            if (a.frameMaterial === 'glass' || (a.type === 'glass_frame' && !a.frameMaterial)) {
                frameSurcharge += qty * (cfg.glassFrameSurchargePerPiece || 0);
            } else if (a.frameMaterial === 'acrylic') {
                frameSurcharge += qty * (cfg.acrylicFrameSurchargePerPiece || 0);
            }
        }
    });

    const is2_5Ton =
        maxCustomDimension >= 160 ||
        totalSizePoints > 280 ||
        totalPieces > 12 ||
        largePieceCount >= 3 ||
        hasInstallation;

    const isInterRegion = originRegion !== destRegion;
    const hasStairs = originElevator === 'stairs' || destElevator === 'stairs';
    const consolidationApplied = tripType === 'consolidation' && isInterRegion && !is2_5Ton && !hasInstallation;
    const isSmallShuttle =
        consolidationApplied && !isDpRequested && totalPieces <= 5 && totalSizePoints <= 120;

    const recommendedTruck = isSmallShuttle
        ? '지방 정기 혼적 셔틀 (1톤 미술품 전용 탑차)'
        : is2_5Ton
        ? '2.5톤 무진동 특수탑차 (협력 용차 연계)'
        : '1톤 미술품 전용 탑차';

    let handlersCount = isSmallShuttle ? (hasStairs ? 2 : 1) : 2;
    if (!isSmallShuttle) {
        if (is2_5Ton || largePieceCount >= 2 || hasStairs || hasInstallation) {
            handlersCount = 3;
        }
        if (isDpRequested) {
            handlersCount = Math.max(cfg.dpMinHandlers || 3, handlersCount);
        }
        if (is2_5Ton && hasStairs && (largePieceCount >= 3 || hasInstallation)) {
            handlersCount = Math.max(4, handlersCount);
        }
    }

    // 인접 권역 쌍 정의 (수도권↔충청, 충청↔전라, 충청↔경상, 전라↔경상 = 인접 / 수도권↔전라·경상 = 장거리 / 강원·도서 = 특수)
    const NEAR_REGION_PAIRS = new Set([
        'capital:chungcheong',
        'chungcheong:capital',
        'chungcheong:jeolla',
        'jeolla:chungcheong',
        'chungcheong:gyeongsang',
        'gyeongsang:chungcheong',
        'jeolla:gyeongsang',
        'gyeongsang:jeolla',
    ]);

    let baseVehicleCost = is2_5Ton ? cfg.local2_5Ton : cfg.local1Ton;
    if (isSmallShuttle) {
        const shuttleUnit = cfg.shuttlePricePerPerson || 250000;
        const extraPieces = Math.max(0, totalPieces - 1);
        baseVehicleCost = shuttleUnit + extraPieces * Math.round(shuttleUnit * 0.25);
    } else if (isInterRegion) {
        if (originRegion === 'gangwon_jeju' || destRegion === 'gangwon_jeju') {
            baseVehicleCost = is2_5Ton ? cfg.interIsland2_5Ton : cfg.interIsland1Ton;
        } else if (NEAR_REGION_PAIRS.has(`${originRegion}:${destRegion}`)) {
            baseVehicleCost = is2_5Ton ? cfg.interNear2_5Ton : cfg.interNear1Ton;
        } else {
            baseVehicleCost = is2_5Ton ? cfg.interFar2_5Ton : cfg.interFar1Ton;
        }
    } else if (originRegion === 'gangwon_jeju') {
        baseVehicleCost = is2_5Ton ? cfg.localGangwonJeju2_5Ton : cfg.localGangwonJeju1Ton;
    }

    if (tripType === 'round_trip') {
        baseVehicleCost = Math.round(baseVehicleCost * 2 * (1 - cfg.roundTripDiscountRate));
    } else if (consolidationApplied && !isSmallShuttle) {
        baseVehicleCost = Math.round(baseVehicleCost * (1 - cfg.consolidationDiscountRate));
    }

    const tripMultiplier = tripType === 'round_trip' ? 2 : 1;
    const baseLaborPerPerson =
        tripType === 'round_trip' ? cfg.laborRoundTripPerPerson : cfg.laborOneWayPerPerson;
    let laborCost = isSmallShuttle ? 0 : handlersCount * baseLaborPerPerson;
    if (hasStairs) {
        laborCost += handlersCount * cfg.stairSurchargePerPerson * tripMultiplier;
    }

    let packagingCost = frameSurcharge;
    if (packaging === 'museum') packagingCost += totalPieces * cfg.packagingMuseumPerPiece;
    else if (packaging === 'crate') packagingCost += totalPieces * cfg.packagingCratePerPiece;

    let installCost = 0;
    if (effectiveInstallation === 'basic') installCost = totalPieces * cfg.installBasicPerPiece;
    else if (effectiveInstallation === 'laser') installCost = totalPieces * cfg.installLaserPerPiece;

    const ladderCost = ladderTruck ? cfg.ladderTruckFee * tripMultiplier : 0;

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
