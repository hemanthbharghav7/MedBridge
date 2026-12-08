# MEDBRIDGE — MySQL Database Setup (Phase 1)

This folder contains the Phase 1 MySQL schema for **MEDBRIDGE** authentication and facility registration (`facilities` and `users`).

## Files
- `schema.sql` — Creates the `medbridge` database, `facilities` table, `users` table, and runs verification queries.

## Option 1: Run inside MySQL Workbench (Recommended)
1. Open **MySQL Workbench** and connect to `root@localhost:3306`.
2. In the top-right `+` menu, click **Open Script...** (or **File → Open SQL Script...**).
3. Select `database/schema.sql` from this repository.
4. Click **Execute** (or **Run → Execute All**).
5. Refresh the **SCHEMAS** sidebar on the left to confirm `medbridge` with tables `facilities` and `users`.

## Option 2: Run via Command Prompt / PowerShell
Run the command below (it will prompt you for your MySQL `root` password):

```cmd
"C:\Program Files\MySQL\MySQL SERVER 8\bin\mysql.exe" -u root -p < database\schema.sql
```

Or in PowerShell:

```powershell
Get-Content .\database\schema.sql | & "C:\Program Files\MySQL\MySQL SERVER 8\bin\mysql.exe" -u root -p
```

> **Note:** Phase 1 covers only public pages and authentication. Inventory, prediction, expiry, transfer, and procurement tables belong to later development phases.
