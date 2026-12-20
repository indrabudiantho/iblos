import { z } from 'zod';
import { MenuTreeNodeSchema } from './rbac.schema.js';

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  tenantId: z.string().uuid().nullable().optional(),
  branchId: z.string().uuid().nullable().optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const JwtUserClaimsSchema = z.object({
  sub: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  tenantId: z.string().uuid().nullable(),
  branchId: z.string().uuid().nullable(),
});
export type JwtUserClaims = z.infer<typeof JwtUserClaimsSchema>;

export const UserScopeAssignmentDtoSchema = z.object({
  id: z.string().uuid(),
  roleId: z.string().uuid(),
  roleCode: z.string(),
  roleName: z.string(),
  scopeLevel: z.enum(['GLOBAL', 'TENANT', 'BRANCH']),
  tenantId: z.string().uuid().nullable(),
  tenantName: z.string().nullable(),
  branchId: z.string().uuid().nullable(),
  branchName: z.string().nullable(),
});
export type UserScopeAssignmentDto = z.infer<typeof UserScopeAssignmentDtoSchema>;

export const AuthMeResponseSchema = z.object({
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email(),
    fullName: z.string(),
    isActive: z.boolean(),
  }),
  activeScope: z.object({
    tenantId: z.string().uuid().nullable(),
    branchId: z.string().uuid().nullable(),
  }),
  roles: z.array(UserScopeAssignmentDtoSchema),
  permissions: z.array(z.string()),
  menus: z.array(MenuTreeNodeSchema),
});
export type AuthMeResponse = z.infer<typeof AuthMeResponseSchema>;

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  profile: AuthMeResponseSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
