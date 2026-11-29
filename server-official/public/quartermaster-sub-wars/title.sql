insert or ignore into titles ( title_id, title_name, bgg ) values ( 'quartermaster-sub-wars', 'Quartermaster: Sub Wars 军需官', 0 );
/* 已存在 title_id 时 insert or ignore 不会更新 —— 补一条 UPDATE，重跑本脚本也能改名 */
update titles set title_name='Quartermaster: Sub Wars 军需官' where title_id='quartermaster-sub-wars';
