-- Trends (requirement F4): every DEGIRO portfolio upload saves the portfolio's
-- real value for that day, so the net-worth line gets real investment values
-- over time. The bank part is worked out from ING transactions when read.
alter table net_worth_daily
  add column investments numeric(14,2),
  alter column total drop not null;
