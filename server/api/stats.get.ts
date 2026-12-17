// GET /api/stats?exam=
// Сводка текущего пользователя по экзамену для /analytics: уровень и число
// пройденных заданий по разделам. Перед ответом пересчитывает reading и
// listening — так в сводку попадают и попытки, сделанные до user_stats.

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const exam = parseExamValue(getQuery(event).exam);
    return refreshQuizStats(event, client, userId, exam);
});
