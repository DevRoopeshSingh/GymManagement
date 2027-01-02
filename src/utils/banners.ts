import type { UserRole } from './roles';

export interface RoleBannerAsset {
  src: string;
  alt: string;
  objectPosition: string;
}

export const ROLE_BANNERS: Record<UserRole, RoleBannerAsset> = {
  owner: {
    src: '/images/roles/owner-banner.jpg',
    alt: 'Modern, spacious FitGym floor with neatly aligned racks and training zones',
    objectPosition: '66% 48%',
  },
  trainer: {
    src: '/images/roles/trainer-banner.jpg',
    alt: 'Strength training squat racks and barbell coaching zone with directional lighting',
    objectPosition: '68% 38%',
  },
  member: {
    src: '/images/roles/member-banner.jpg',
    alt: 'Moody, motivating boutique fitness studio training interior',
    objectPosition: '66% 48%',
  },
};

export function getRoleBanner(role: UserRole): RoleBannerAsset {
  return ROLE_BANNERS[role];
}
