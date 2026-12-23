import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler } from '../../platform/http/asyncHandler.js';
import { sendResponse } from '../../platform/http/response.js';
import { ApiError } from '../../platform/errors/ApiError.js';
import { defineModule } from '../../platform/modules/defineModule.js';
import { requireRoles, ROLES } from '../auth/guards.js';
import { multipartBody } from '../files/multipart.js';
import { driverLicences } from './driverLicence.js';

/**
 * The driver's own licence, the same for a Food rider, a QC rider and a taxi driver token:
 *   GET  /v1/driver-licence   { state, canWork, expiryDate, number, photo, renewal }
 *   POST /v1/driver-licence   multipart: number, expiryDate (YYYY-MM-DD), photo   -> sent for review
 */
const phoneOf = async (user) => {
    for (const name of user.role === ROLES.DRIVER ? ['TaxiDriver'] : ['FoodDeliveryPartner', 'QCDeliveryPartner']) {
        const row = await mongoose.models[name]?.findOne({ _id: user.userId, deletedAt: null }).select('phone').lean();
        if (row) return row.phone;
    }
    throw ApiError.notFound('Account not found');
};

export const driverLicenceModule = defineModule({
    name: 'driverLicence',
    mounts: ({ auth, limiters }) => {
        const r = express.Router();
        r.get('/', asyncHandler(async (req, res) => sendResponse(res, 200, 'Licence', await driverLicences.get(await phoneOf(req.user)))));
        r.post('/', limiters.sensitiveActionRateLimiter, multipartBody({ maxFiles: 1, maxFields: 5, maxBytes: 9 * 1024 * 1024, maxFileBytes: 8 * 1024 * 1024 }), asyncHandler(async (req, res) =>
            sendResponse(res, 201, 'Licence sent for review', await driverLicences.submit(await phoneOf(req.user), req.body || {}, req.files || []))));
        return [{ path: '/v1/driver-licence', handlers: [auth.authenticate, requireRoles(ROLES.DELIVERY_PARTNER, ROLES.DRIVER), r] }];
    },
    jobs: [{ name: 'licence-expiry', everyMs: 10 * 60_000, runOnStart: true, run: () => driverLicences.sweep() }],
});

const rejectBody = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(300) });

/**
 * The admin's licence actions on one driver, added to an admin router that already lists them (Food riders, QC riders, taxi drivers):
 *   GET <base>/:id/licence      POST <base>/:id/licence/unban | ban | approve | reject { reason }
 * `phone(req)` finds the driver's phone (404 when there is none); `audit` is the area's own audit writer.
 */
export const addLicenceAdminRoutes = (r, { base = '', read, write, phone, audit, entity }) => {
    r.get(`${base}/:id/licence`, read, asyncHandler(async (req, res) => sendResponse(res, 200, 'Licence', await driverLicences.get(await phone(req)))));
    const act = (name, message, run) => r.post(`${base}/:id/licence/${name}`, write, asyncHandler(async (req, res) => {
        const p = await phone(req);
        const reason = name === 'reject' ? rejectBody.safeParse(req.body ?? {}) : null;
        if (reason && !reason.success) throw ApiError.badRequest(reason.error.issues[0].message);
        const out = await run(p, { by: req.admin?.id || null, reason: reason?.data.reason || '' });
        await audit(req, `driver.licence_${name}`, { entity, entityId: req.params.id, meta: { expiry: out.expiryDate, ...(reason ? { reason: reason.data.reason } : {}) } });
        sendResponse(res, 200, message, out);
    }));
    act('unban', 'Driver can work again', (p, { by }) => driverLicences.unban(p, by));
    act('ban', 'Driver is banned again', (p) => driverLicences.ban(p));
    act('approve', 'Licence approved', (p, { by }) => driverLicences.decide(p, 'approved', { by }));
    act('reject', 'Licence rejected', (p, { by, reason }) => driverLicences.decide(p, 'rejected', { by, reason }));
};
