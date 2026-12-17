-- CreateTable
CREATE TABLE `HourlyBar` (
    `ts` BIGINT NOT NULL,
    `open` DOUBLE NOT NULL,
    `high` DOUBLE NOT NULL,
    `low` DOUBLE NOT NULL,
    `close` DOUBLE NOT NULL,
    `ticks` INTEGER NOT NULL DEFAULT 0,
  `source` VARCHAR(32) NOT NULL DEFAULT 'tick-agg',
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`ts`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `HourlyBar_ts_idx` ON `HourlyBar`(`ts`);