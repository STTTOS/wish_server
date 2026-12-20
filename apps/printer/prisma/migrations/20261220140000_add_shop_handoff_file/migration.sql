-- CreateTable
CREATE TABLE `ShopHandoffFile` (
    `id` VARCHAR(191) NOT NULL,
    `shopCode` VARCHAR(64) NOT NULL,
    `originalName` VARCHAR(500) NOT NULL,
    `cosKey` VARCHAR(500) NOT NULL,
    `cosUrl` VARCHAR(1000) NOT NULL,
    `mime` VARCHAR(128) NULL,
    `size` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deletedAt` DATETIME(3) NULL,

    INDEX `ShopHandoffFile_shopCode_createdAt_idx`(`shopCode`, `createdAt`),
    INDEX `ShopHandoffFile_shopCode_deletedAt_createdAt_idx`(`shopCode`, `deletedAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;