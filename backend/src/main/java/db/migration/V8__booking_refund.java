package db.migration;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/**
 * Refunds on cancellation: the REFUND credit transaction type and the refund recorded on a booking. A Java
 * migration because V6 left the credit_transaction type CHECK unnamed, and its generated name differs between
 * PostgreSQL and H2 (tests): it is looked up by its clause, dropped and replaced by a named one.
 */
public class V8__booking_refund extends BaseJavaMigration {

    private static final String FIND_TYPE_CHECK = """
            SELECT tc.constraint_name
            FROM information_schema.table_constraints tc
            JOIN information_schema.check_constraints cc
              ON cc.constraint_schema = tc.constraint_schema AND cc.constraint_name = tc.constraint_name
            WHERE tc.table_name = 'credit_transaction' AND tc.constraint_type = 'CHECK'
              AND cc.check_clause LIKE '%CONSUMPTION%'""";

    private static final String[] STATEMENTS = {
            // A REFUND gives back, to the ledger, the credits of the booking it references.
            """
            ALTER TABLE credit_transaction ADD CONSTRAINT chk_credit_transaction_type CHECK (
                (type = 'PURCHASE' AND credits > 0 AND amount >= 0 AND pack_size IS NOT NULL)
                OR (type = 'CONSUMPTION' AND credits < 0)
                OR (type = 'REFUND' AND credits > 0 AND booking_id IS NOT NULL))""",
            // What cancelling a paid booking gave back; all null until then. The charge to refund is
            // booking.charge_reference (V7).
            "ALTER TABLE booking ADD COLUMN refunded_credits INTEGER CHECK (refunded_credits >= 0)",
            "ALTER TABLE booking ADD COLUMN refunded_amount DECIMAL(8, 2) CHECK (refunded_amount >= 0)",
            "ALTER TABLE booking ADD COLUMN refund_reference VARCHAR(100)",
            "ALTER TABLE booking ADD COLUMN refunded_at TIMESTAMP"
    };

    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        try (Statement statement = connection.createStatement()) {
            List<String> typeChecks = new ArrayList<>();
            try (ResultSet found = statement.executeQuery(FIND_TYPE_CHECK)) {
                while (found.next()) {
                    typeChecks.add(found.getString(1));
                }
            }
            if (typeChecks.size() != 1) {
                throw new IllegalStateException("Expected one type CHECK on credit_transaction, found " + typeChecks);
            }
            statement.execute("ALTER TABLE credit_transaction DROP CONSTRAINT \"" + typeChecks.get(0) + "\"");
            for (String sql : STATEMENTS) {
                statement.execute(sql);
            }
        }
    }
}
