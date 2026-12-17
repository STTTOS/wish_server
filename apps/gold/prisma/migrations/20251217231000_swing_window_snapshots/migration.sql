-- CreateTable
CREATE TABLE `SwingWindowSnapshot` (
    `fromTs` BIGINT NOT NULL,
    `toTs` BIGINT NOT NULL,
    `minAmpCnyG` DOUBLE NOT NULL,
    `legCount` INTEGER NOT NULL,
    `maxAmpCnyG` DOUBLE NULL,
    `totalAmpCnyG` DOUBLE NULL,
    `fx` DOUBLE NULL,
    `computedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`fromTs`, `toTs`, `minAmpCnyG`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `SwingWindowSnapshot_computedAt_idx` ON `SwingWindowSnapshot`(`computedAt`);