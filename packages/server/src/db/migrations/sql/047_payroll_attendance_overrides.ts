import type { Knex } from "knex";

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("payroll_attendance_overrides", (t) => {
    t.string("id", 64).primary();
    t.bigInteger("org_id").unsigned().notNullable();
    t.bigInteger("empcloud_user_id").unsigned().notNullable();
    t.smallint("year").unsigned().notNullable();
    t.tinyint("month").unsigned().notNullable();
    t.decimal("total_days", 4, 2).notNullable();
    t.decimal("present_days", 4, 2).notNullable();
    t.decimal("absent_days", 4, 2).notNullable();
    t.decimal("lop_days", 4, 2).notNullable();
    t.timestamps(true, true);
    t.unique(["org_id", "year", "month", "empcloud_user_id"], "payroll_att_override_period_user");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists("payroll_attendance_overrides");
}
