-- #968：早期导入把同一导入时刻写成了所有补发计划的计划时间。按补发顺序逐日顺延，只回填未手工改过的记录。
UPDATE distribution_jobs
SET planned_at = created_at + (catchup_order - 1) * 86400000
WHERE catchup_order IS NOT NULL
  AND planned_at = created_at;
