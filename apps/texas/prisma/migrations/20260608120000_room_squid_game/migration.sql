-- AlterTable
ALTER TABLE `Room` ADD COLUMN `squidGameEnabled` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `PlayerMatchRecord` ADD COLUMN `squidSettlePaid` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `squidSettleReceived` INTEGER NOT NULL DEFAULT 0;