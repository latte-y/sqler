-- 社員・部署のデータセット
CREATE TABLE departments (
  id        INTEGER PRIMARY KEY,
  name      VARCHAR(50) NOT NULL,
  location  VARCHAR(50)
);

CREATE TABLE employees (
  id             INTEGER PRIMARY KEY,
  name           VARCHAR(50) NOT NULL,
  department_id  INTEGER REFERENCES departments (id),
  manager_id     INTEGER REFERENCES employees (id),
  salary         INTEGER NOT NULL,
  hired_at       DATE NOT NULL
);

COMMENT ON TABLE departments IS '部署';
COMMENT ON COLUMN departments.id IS '部署ID（主キー）';
COMMENT ON COLUMN departments.name IS '部署名';
COMMENT ON COLUMN departments.location IS '所在地（拠点）。未定の部署は NULL';

COMMENT ON TABLE employees IS '社員。manager_id で上司（同じテーブルの社員）を参照する';
COMMENT ON COLUMN employees.id IS '社員ID（主キー）';
COMMENT ON COLUMN employees.name IS '氏名';
COMMENT ON COLUMN employees.department_id IS '所属部署ID（departments.id）。未配属の社員は NULL';
COMMENT ON COLUMN employees.manager_id IS '上司の社員ID（employees.id）。最上位（社長）は NULL';
COMMENT ON COLUMN employees.salary IS '月給（円）';
COMMENT ON COLUMN employees.hired_at IS '入社日';
