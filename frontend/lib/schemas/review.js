import { z } from 'zod';

const rating = z.coerce.number({ message: 'Pick a rating.' }).int().min(1, 'Pick a rating.').max(5, 'Pick a rating.');

/** The assigned seller's review of the client (POST /seller/projects/{id}/review/). */
export const sellerReviewSchema = z.object({
    rating_communication: rating,
    rating_requirements: rating,
    rating_payment: rating,
    comment: z.string().trim().max(2000, 'Keep it under 2,000 characters.').optional().default(''),
});

export const SELLER_REVIEW_CRITERIA = [
    { name: 'rating_communication', label: 'Communication', hint: 'Responsive and easy to work with' },
    { name: 'rating_requirements', label: 'Clear brief', hint: 'Requirements and feedback were clear' },
    { name: 'rating_payment', label: 'Payment', hint: 'Paid on time' },
];

/** The client's review of a completed project (POST /client/projects/{id}/review/). */
export const clientReviewSchema = z.object({
    rating_communication: rating,
    rating_quality: rating,
    rating_timeliness: rating,
    comment: z.string().trim().max(2000, 'Keep it under 2,000 characters.').optional().default(''),
    accept_portfolio_image: z.boolean().default(true),
});

export const CLIENT_REVIEW_CRITERIA = [
    { name: 'rating_communication', label: 'Communication', hint: 'Responsive, clear updates, easy to work with' },
    { name: 'rating_quality', label: 'Quality', hint: 'The work does what was asked, and does it well' },
    { name: 'rating_timeliness', label: 'Timeliness', hint: 'Milestones and the deadline were met' },
];
