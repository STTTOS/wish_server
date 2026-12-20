import { PrismaClient } from '@prisma/printer-client'

const prisma = new PrismaClient()

export const { user, printFile, shopHandoffFile } = prisma

export default prisma
