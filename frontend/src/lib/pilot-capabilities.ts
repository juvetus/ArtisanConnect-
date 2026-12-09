export const MOBILE_MONEY_TEST_MODE = process.env.NEXT_PUBLIC_MOBILE_MONEY_MODE !== 'live';
export const CARRIER_SIMULATION_MODE = process.env.NEXT_PUBLIC_CARRIER_MODE !== 'live';
export const MOBILE_MONEY_ENABLED = process.env.NEXT_PUBLIC_MOBILE_MONEY_ENABLED === 'true';
export const CARRIER_ENABLED = process.env.NEXT_PUBLIC_CARRIER_ENABLED === 'true';
export const PHONE_AUTH_ENABLED = process.env.NEXT_PUBLIC_PHONE_AUTH_ENABLED === 'true';