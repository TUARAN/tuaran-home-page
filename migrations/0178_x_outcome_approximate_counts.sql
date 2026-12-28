-- X 大互动效果回查：过万粉后 X 主页只显示 10.7K 这类缩写，记录近似读数标记。
-- 近似值不等于精确值；工作台展示和净增粉计算都带上约数说明。
ALTER TABLE x_follower_snapshots ADD COLUMN followers_approximate INTEGER NOT NULL DEFAULT 0;
ALTER TABLE x_follower_snapshots ADD COLUMN following_approximate INTEGER NOT NULL DEFAULT 0;
ALTER TABLE community_account_profiles ADD COLUMN followers_approximate INTEGER NOT NULL DEFAULT 0;
ALTER TABLE community_account_profiles ADD COLUMN following_approximate INTEGER NOT NULL DEFAULT 0;
