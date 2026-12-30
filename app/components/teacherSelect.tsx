import { inputClass } from "./actionForm";

export default function TeacherSelect({
  name,
  teachers,
  defaultValue,
}: {
  name: string;
  teachers: { id: number; name: string }[];
  defaultValue?: number | null;
}) {
  return (
    <select name={name} defaultValue={defaultValue ?? ""} className={inputClass}>
      <option value="">Unassigned</option>
      {teachers.map((teacher) => (
        <option key={teacher.id} value={teacher.id}>
          {teacher.name}
        </option>
      ))}
    </select>
  );
}
