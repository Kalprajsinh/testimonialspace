const z = require("zod");

const Organizationdata = z.object({
    admin: z.string().min(1),
    name: z.string().min(1),
    logo: z.string().optional().default(""),
    title: z.string().min(1),
    message: z.string().min(1)
});

const organizationUpdateSchema = z.object({
    admin: z.string().min(1),
    name: z.string().min(1),
    title: z.string().min(1).optional(),
    message: z.string().min(1).optional(),
    logo: z.string().optional()
});

const bulkFavoriteSchema = z.object({
    admin: z.string().min(1),
    organizationName: z.string().min(1),
    selectedEmails: z.array(z.string().email()),
    replaceExisting: z.boolean().optional().default(true)
});

const userdatatext = z.object({
    admin: z.string(),
    name: z.string(),
    email: z.string().email(),
    photo: z.string(),
    text: z.string(),
    star: z.number(),
    organizationName: z.string(),
    favorite: z.boolean().optional()
});

const userdatavideo = z.object({
    admin: z.string(),
    name: z.string(),
    email: z.string().email(),
    photo: z.string(),
    video: z.string(),
    star: z.number(),
    organizationName: z.string(),
    favorite: z.boolean().optional()
});

module.exports = {
    Organizationdata,
    organizationUpdateSchema,
    bulkFavoriteSchema,
    userdatatext,
    userdatavideo
};
