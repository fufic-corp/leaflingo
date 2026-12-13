// Типы письменных заданий по экзаменам: время и объём как в реальных тестах.
// Общие для клиента (таймер, свободная тренировка) и сервера (дневная
// сессия, проверка текста).
//
// Источники (декабрь 2026):
//  - TOEFL iBT (формат с 21.01.2026): Write an Email — 7 мин, минимума слов
//    ETS не задаёт («write as much as you can»); Academic Discussion — 10 мин,
//    от 100 слов.
//  - IELTS: Task 2 (эссе) — рекомендовано 40 мин из 60, минимум 250 слов;
//    за меньший объём снижается балл. Task 1 Academic (описание графика) не
//    берём: для неё нужна картинка.
//  - Digitaler TestDaF, Schreiben: Aufgabe 1 (аргументативный текст) — 30 мин,
//    ориентир от 200 слов. Aufgabe 2 (пересказ текста и графика) не берём:
//    нужна графика.
import type { ExamValue } from './exams';

export type WritingPrompt = {
    id: string;
    text: string;
    // TOEFL email: что обязательно упомянуть в письме
    points?: string[];
    // TOEFL discussion: ответы других студентов на вопрос преподавателя
    posts?: { author: string; text: string }[];
    // Эталонный ответ высокого уровня на эту тему: показывается после
    // проверки, под исправлениями. Абзацы разделены пустой строкой.
    // Нет только у старых сессий, где сохранена одна формулировка темы.
    sample?: string;
};

export type WritingTaskType = {
    key: string;
    label: string;
    // что делает студент — показывается над заданием
    instructions: string;
    placeholder: string;
    minutes: number;
    // официальный минимум (меньше — штраф к баллу)
    minWords?: number;
    // неофициальный ориентир, если минимума нет
    targetWords?: number;
    prompts: WritingPrompt[];
};

// Эталон по абзацам: так тексты читаются в коде без длинных строк с \n.
const paras = (...paragraphs: string[]) => paragraphs.join('\n\n');

export const WRITING_TASKS: Record<ExamValue, WritingTaskType[]> = {
    toefl: [
        {
            key: 'email',
            label: 'Write an Email',
            instructions:
                'Write an email that covers every point below. Write as much as you can, in complete sentences.',
            placeholder: 'Write your email here…',
            minutes: 7,
            prompts: [
                {
                    id: 'toefl-email-1',
                    text: 'You joined the student photography club this semester. The club has planned its next trip for the same day as one of your final exams. Write an email to the club president, Ms. Rivera.',
                    points: [
                        'Explain the problem.',
                        'Ask whether the trip could be moved to another day.',
                        'Suggest how you could still help with the trip.',
                    ],
                    sample: paras(
                        'Dear Ms. Rivera,',
                        'I hope you are doing well. I am really enjoying my first semester in the photography club, and I was excited to see the plans for our next trip to the nature reserve. Unfortunately, the trip is scheduled for December 12, which is the same day as my final exam in organic chemistry, so I will not be able to join the group.',
                        'I was wondering whether the trip could be moved to another day, perhaps the following Saturday. Several other members also have exams that week, so a later date might allow more people to take part.',
                        "If the date cannot be changed, I would still like to contribute. For example, I could research the best shooting locations in the reserve, prepare a short guide on photographing birds, or help edit and post everyone's pictures on the club website after the trip.",
                        'Thank you for considering my request.',
                        'Best regards,\nAlex Kim',
                    ),
                },
                {
                    id: 'toefl-email-2',
                    text: 'Two days ago you borrowed a laptop from the university library, and it has stopped turning on. Write an email to the library technology desk.',
                    points: [
                        'Describe what happened.',
                        'Explain how this affects your coursework.',
                        'Ask what you should do next.',
                    ],
                    sample: paras(
                        'Dear Technology Desk Staff,',
                        'Two days ago I borrowed a laptop from the main library (device number L-214). It worked perfectly at first, but yesterday evening the screen suddenly went black while I was typing, and since then the laptop has not turned on at all. I charged it overnight and tried a different outlet, but nothing has changed.',
                        "This is a serious problem for me because I do not have another computer at the moment. I have a research paper for my history seminar due on Friday, and all of my drafts are saved on the laptop's desktop. I am worried that I might lose my work and miss the deadline.",
                        'Could you please tell me what I should do next? Should I bring the laptop to your desk today, and would it be possible to borrow a replacement while it is being repaired? I would also appreciate any help recovering my files.',
                        'Thank you very much for your help.',
                        'Sincerely,\nJordan Lee',
                    ),
                },
                {
                    id: 'toefl-email-3',
                    text: 'In class, your professor, Dr. Okafor, mentioned a summer research project that is looking for student assistants. Write an email to Dr. Okafor.',
                    points: [
                        'Explain why you are interested in the project.',
                        'Describe a skill or experience that would help you.',
                        'Ask about the next steps.',
                    ],
                    sample: paras(
                        'Dear Dr. Okafor,',
                        "In yesterday's lecture, you mentioned that your summer research project on urban water quality is looking for student assistants. I am very interested in this opportunity because environmental science is the field I hope to specialize in, and I would love to gain hands-on research experience before my final year.",
                        'I believe I could be useful to the project. Last semester I completed Introduction to Statistics with an A, and I regularly use Excel and R to analyze data. In addition, I volunteered with a local river clean-up organization, where I collected water samples and recorded the results carefully.',
                        'Could you please let me know what the next steps are? I would be happy to send you my résumé or to stop by during your office hours to discuss the position.',
                        'Thank you for your time.',
                        'Kind regards,\nMaria Santos',
                    ),
                },
                {
                    id: 'toefl-email-4',
                    text: 'Your neighbor in the dormitory often plays loud music late at night, and you have an important exam next week. Write an email to the dormitory manager, Mr. Chen.',
                    points: [
                        'Describe the situation.',
                        'Explain why it is a problem for you.',
                        'Propose a solution.',
                    ],
                    sample: paras(
                        'Dear Mr. Chen,',
                        'I am writing to ask for your help with a noise problem in my dormitory. I live in room 312 of Maple Hall, and for the past two weeks my neighbor in room 314 has been playing loud music almost every night, often until two or three in the morning. I have politely asked him twice to turn it down, but the situation has not improved.',
                        'This is becoming a serious problem for me. I have an important economics exam next week, and I need to study in the evenings and get enough sleep. Because of the noise, I have been waking up exhausted and finding it hard to concentrate in class.',
                        'Would it be possible for you to remind all residents of the quiet hours from 11 p.m. to 7 a.m.? Alternatively, perhaps you could speak with my neighbor directly or arrange a short meeting with the three of us so that we can find a solution that works for everyone.',
                        'Thank you for your understanding.',
                        'Best regards,\nDaniel Novak',
                    ),
                },
            ],
        },
        {
            key: 'academic_discussion',
            label: 'Academic Discussion',
            instructions:
                "Your professor has posted a question in a class discussion. Write a post that answers the question, states and supports your opinion, and adds something new to the discussion.",
            placeholder: 'Write your post here…',
            minutes: 10,
            minWords: 100,
            prompts: [
                {
                    id: 'toefl-discussion-1',
                    text: 'Professor: Cities around the world are trying to reduce traffic. Some people think public transport should be free for everyone. Others think the money would be better spent on new bike lanes and safer streets for walking. Which approach would reduce traffic more effectively, and why?',
                    posts: [
                        {
                            author: 'Claire',
                            text: 'Free buses and trains would change habits quickly. If a ride costs nothing, many people would leave their cars at home, especially for short trips to work or school.',
                        },
                        {
                            author: 'Andrew',
                            text: 'I am not sure price is the real problem. People drive because buses are slow and crowded. Good bike lanes give them a fast, healthy option that does not depend on a timetable.',
                        },
                    ],
                    sample: paras(
                        "I understand Claire's point that free transport would attract new passengers, but I agree with Andrew that price is not the main reason people drive. In my opinion, investing in bike lanes and safer streets would reduce traffic more effectively. In my hometown, the city built a network of protected bike lanes three years ago, and now many of my friends cycle to the university because it is faster than sitting in traffic. A bus that is free but still stuck in the same traffic jams will not convince drivers to leave their cars at home. Moreover, bike lanes are largely a one-time investment, while free public transport would cost the city money every single year. That money could instead make streets safer, which would encourage even more people to walk or cycle for short trips.",
                    ),
                },
                {
                    id: 'toefl-discussion-2',
                    text: 'Professor: Many universities now record lectures and post them online. Supporters say recordings help students review difficult material. Critics say they encourage students to skip class. Should universities record all of their lectures? Why or why not?',
                    posts: [
                        {
                            author: 'Maya',
                            text: 'Recordings are useful when you are sick or when the professor speaks quickly. I often rewatch parts of a lecture before exams, and it helps me a lot.',
                        },
                        {
                            author: 'Daniel',
                            text: 'In my experience, when lectures are recorded, half the class stops coming. Students lose the chance to ask questions and discuss ideas with others.',
                        },
                    ],
                    sample: paras(
                        'Both Maya and Daniel make valid points, but I believe universities should record all of their lectures. Daniel worries that students will skip class, but in my view attendance depends much more on the quality of a lecture than on whether a recording exists. If a class is interactive, students will still come to ask questions and take part in discussions. What recordings really offer is fairness. Some students work part-time, have long commutes or have learning difficulties, and a recording lets them catch up at their own pace. In addition, international students like me sometimes miss key terms when a professor speaks quickly, so being able to pause and replay a difficult explanation is extremely helpful. Instead of refusing to record lectures, professors could encourage attendance with short in-class activities that count toward the final grade.',
                    ),
                },
                {
                    id: 'toefl-discussion-3',
                    text: 'Professor: Some companies are testing a four-day work week with the same pay. Do you think a shorter work week is a good idea for both employees and businesses? Explain your view.',
                    posts: [
                        {
                            author: 'Sofia',
                            text: 'Rested employees make fewer mistakes. An extra day off would improve health and motivation, so companies would probably get the same amount of work done.',
                        },
                        {
                            author: 'Liam',
                            text: 'It might work in offices, but not in hospitals or shops that need staff every day. For those businesses, it would just mean hiring more people and higher costs.',
                        },
                    ],
                    sample: paras(
                        "I think a four-day work week is a good idea for both employees and businesses, although it cannot work in exactly the same way everywhere. Sofia is right that rested employees are more productive. When people know they have a long weekend ahead, they tend to focus better and waste less time in unnecessary meetings. However, I also understand Liam's concern about hospitals and shops. In my opinion, the solution is flexibility rather than one rule for everyone. For example, a supermarket could keep its normal opening hours but organize its staff into rotating shifts, so that each employee works four days while the store stays open seven days a week. Businesses would also benefit in the long run, because employees who are less tired are less likely to quit, and the company saves money on hiring and training new workers.",
                    ),
                },
            ],
        },
    ],

    ielts: [
        {
            key: 'essay',
            label: 'Task 2: Essay',
            instructions:
                'Write an essay in response to the question. Give reasons for your answer and include relevant examples from your own knowledge or experience.',
            placeholder: 'Write your essay here…',
            minutes: 40,
            minWords: 250,
            prompts: [
                {
                    id: 'ielts-essay-1',
                    text: 'Some people think technology makes our lives more complicated. To what extent do you agree or disagree?',
                    sample: paras(
                        'It is often claimed that modern technology, rather than simplifying our lives, has made them more complicated. While I accept that digital devices bring new pressures, I largely disagree with this view, since technology has made most everyday tasks considerably easier.',
                        'Admittedly, technology has created certain complications. Smartphones and laptops mean that many employees are expected to answer emails late in the evening or at weekends, which blurs the line between work and private life. In addition, people now have to manage dozens of online accounts and passwords, and older people in particular may find constant software updates confusing and stressful. For these groups, technology can feel like a burden rather than a benefit.',
                        'Nevertheless, I believe these problems are outweighed by the convenience that technology provides. Activities that once took hours can now be completed in minutes: paying bills, booking tickets or transferring money no longer requires a visit to a bank or a travel agent. Communication has also become far simpler, as video calls allow families living in different countries to see each other every day at almost no cost. Furthermore, information is more accessible than ever before; a student who once had to travel to a library can now find reliable sources online within seconds.',
                        'Moreover, many of the difficulties associated with technology are a matter of habit rather than of the technology itself. People can choose to switch off notifications, use password managers or take short courses to improve their digital skills.',
                        'In conclusion, although technology has introduced some new challenges, especially concerning work-life balance and digital literacy, I would argue that, on the whole, it has made our lives simpler and more efficient.',
                    ),
                },
                {
                    id: 'ielts-essay-2',
                    text: 'Many believe that studying abroad is the best way to learn a language. Discuss the advantages and disadvantages of studying abroad.',
                    sample: paras(
                        'Many people believe that the most effective way to master a foreign language is to study in a country where it is spoken. Studying abroad certainly offers significant linguistic and personal benefits, but it also involves considerable costs and challenges.',
                        'The main advantage of studying abroad is complete immersion in the language. Students have to use it every day, not only in lectures but also when shopping, renting accommodation or making friends. This constant practice develops listening skills and fluency much faster than a few hours of classroom lessons per week. In addition, learners become familiar with natural, everyday expressions and cultural references that textbooks rarely include. Living independently in another culture also builds confidence and adaptability, qualities that are highly valued by employers.',
                        'On the other hand, studying abroad has several drawbacks. The most obvious is the financial burden: tuition fees, flights and living costs in popular destinations such as the United Kingdom or Australia are beyond the reach of many families. Furthermore, some students experience loneliness and culture shock, which can affect both their mental health and their academic performance. Ironically, immersion is not guaranteed either, as many international students spend most of their free time with people from their own country and therefore speak their native language more often than the target language.',
                        'In conclusion, studying abroad can greatly accelerate language learning and personal development, provided that students actively seek contact with local people. However, because of its high cost and emotional challenges, it is not the only effective route, and well-organised courses combined with regular online practice can lead to excellent results at home.',
                    ),
                },
                {
                    id: 'ielts-essay-3',
                    text: 'Some people think governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?',
                    sample: paras(
                        'In many countries, governments have to decide whether to spend limited budgets on public transport or on building new roads. I strongly agree that public transport should be the priority, as it offers greater long-term benefits for both cities and the environment.',
                        "The first reason is that new roads rarely solve traffic congestion. Transport experts often refer to the idea of 'induced demand': when a road is widened, driving temporarily becomes faster, so more people choose to travel by car and the road soon becomes as crowded as before. By contrast, an efficient metro or bus network can move thousands of passengers per hour while occupying far less space. Cities such as Hong Kong and Singapore have shown that reliable public transport can keep the number of private cars remarkably low.",
                        'Secondly, investing in public transport is better for the environment and for public health. Cars are a major source of air pollution and greenhouse gas emissions, and building more roads simply encourages their use. Trains and electric buses produce far lower emissions per passenger, which leads to cleaner air and fewer respiratory illnesses.',
                        'Admittedly, roads remain essential, especially in rural areas where public transport is not practical, and for the delivery of goods. However, this means that governments should maintain existing roads and build new ones only where they are genuinely needed, rather than abandon public transport projects.',
                        'In conclusion, I believe that governments should invest more in public transport than in new roads, because it reduces congestion more effectively and creates healthier cities. Road building should play a supporting role rather than be the main focus of transport policy.',
                    ),
                },
                {
                    id: 'ielts-essay-4',
                    text: 'Is it better to work for a large company or to be self-employed? Discuss both views and give your own opinion.',
                    sample: paras(
                        "Some people prefer the stability of working for a large company, while others would rather be self-employed. Both options have clear advantages, and in my view the better choice depends largely on a person's stage of life and personality.",
                        'On the one hand, working for a large company offers security and structure. Employees receive a regular salary, paid holidays and often health insurance, which allows them to plan for the future, for example when taking out a mortgage. Large organisations also provide training programmes and clear career paths, so young graduates can learn from experienced colleagues and gain skills that would be difficult to acquire on their own. Moreover, responsibility is shared: if a project fails, the financial loss is not carried by one individual.',
                        'On the other hand, self-employment offers freedom and potentially higher rewards. Self-employed people can choose their projects, set their own working hours and work from anywhere, which helps them balance their work and family life. In addition, their income is directly linked to their effort, so a successful freelancer or business owner may eventually earn far more than an employee on a fixed salary. However, this freedom comes with risks, such as an irregular income and the need to handle accounting, marketing and clients alone.',
                        'Personally, I believe that it is wise to begin a career in a large company and consider self-employment later. A few years of employment allow people to build professional skills, savings and contacts, which greatly increase their chances of success if they later decide to work for themselves.',
                        'In conclusion, both paths have merit, but combining them over the course of a career is, in my opinion, the most sensible approach.',
                    ),
                },
                {
                    id: 'ielts-essay-5',
                    text: 'In many countries, people are living longer than before. What problems does this cause for society, and what solutions can you suggest?',
                    sample: paras(
                        'Thanks to advances in medicine and better living conditions, life expectancy has risen in many countries. Although this is a positive development, an ageing population creates serious problems for society, which governments and individuals need to address.',
                        'The most significant problem is financial. As the proportion of elderly people increases, there are fewer working-age adults paying the taxes that fund pensions. This puts enormous pressure on state budgets and may force governments either to raise taxes or to reduce pension payments. A second problem concerns healthcare. Older people are more likely to suffer from chronic illnesses such as diabetes and dementia, so hospitals and care homes face growing demand, longer waiting lists and staff shortages. Finally, many elderly people experience loneliness, especially when their children live far away, which can harm both their mental and physical health.',
                        "There are, however, several possible solutions. To ease the financial burden, governments could gradually raise the retirement age in line with life expectancy and encourage people to save privately for retirement from an early age. In healthcare, investing in prevention, for example through free health checks and campaigns promoting exercise and a balanced diet, would help people stay healthy for longer and reduce long-term costs. Technology can also play a role, as remote monitoring devices allow doctors to follow patients' conditions at home. As for loneliness, local communities could organise volunteer programmes and activities that bring elderly people together with students and young families.",
                        'In conclusion, longer life expectancy brings financial, medical and social challenges, but a combination of pension reform, preventive healthcare and stronger community support can help societies adapt to this demographic change.',
                    ),
                },
                {
                    id: 'ielts-essay-6',
                    text: 'Some people believe that children should start learning a foreign language at primary school rather than secondary school. Do the advantages of this outweigh the disadvantages?',
                    sample: paras(
                        'Many educators argue that children should begin learning a foreign language at primary school instead of waiting until secondary school. In my opinion, the advantages of an early start clearly outweigh the disadvantages.',
                        'The main benefit is that young children learn languages more naturally. At the age of six or seven, children are usually less afraid of making mistakes and are better at imitating new sounds, so they often develop more accurate pronunciation than teenagers. Lessons at this age can be based on songs, games and stories, which makes learning enjoyable and builds a positive attitude towards the language. In addition, starting early simply gives students more years of study, so by the time they leave school they can reach a much higher level.',
                        "There are, admittedly, some disadvantages. Primary school timetables are already full, and adding a foreign language may reduce the time available for core subjects such as mathematics or the children's first language. Another concern is the shortage of qualified teachers: if lessons are taught by teachers with weak language skills, children may learn incorrect forms that are difficult to correct later.",
                        'However, these problems can be solved with careful planning. Short daily lessons of twenty or thirty minutes do not take much time away from other subjects, and governments can invest in training programmes and digital resources to support primary teachers. By contrast, the main advantage of an early start, the chance to absorb a language naturally, cannot easily be gained later in life.',
                        "In conclusion, although introducing foreign languages at primary school requires investment in teachers and careful timetabling, I believe the long-term benefits for children's language skills make it a worthwhile policy.",
                    ),
                },
            ],
        },
    ],

    testdaf: [
        {
            key: 'argumentation',
            label: 'Argumentativer Text',
            instructions:
                'Write in German. Weigh the arguments for and against, take a clear position and support it with reasons and examples.',
            placeholder: 'Schreiben Sie Ihren Text hier…',
            minutes: 30,
            targetWords: 200,
            prompts: [
                {
                    id: 'testdaf-arg-1',
                    text: 'In vielen Ländern wird darüber diskutiert, ob Studiengebühren abgeschafft werden sollten. Welche Argumente sprechen dafür, welche dagegen? Nehmen Sie Stellung und begründen Sie Ihre Meinung.',
                    sample: paras(
                        'In vielen Ländern wird seit Jahren darüber gestritten, ob Studierende für ihr Studium bezahlen sollten. Im Folgenden möchte ich die wichtigsten Argumente für und gegen die Abschaffung von Studiengebühren abwägen.',
                        'Für die Abschaffung spricht vor allem die Chancengleichheit. Wenn ein Studium Geld kostet, entscheiden sich junge Menschen aus einkommensschwachen Familien häufig gegen eine Hochschulausbildung, obwohl sie die nötigen Fähigkeiten besitzen. Außerdem profitiert die gesamte Gesellschaft von gut ausgebildeten Fachkräften, sodass es gerechtfertigt erscheint, die Kosten über Steuern zu finanzieren. Hinzu kommt, dass viele Studierende neben dem Studium arbeiten müssen, um Gebühren und Lebenshaltungskosten zu bezahlen, was ihre Studienleistungen beeinträchtigen kann.',
                        'Andererseits wird oft argumentiert, dass Studiengebühren die Qualität der Lehre verbessern. Mit zusätzlichen Einnahmen könnten Hochschulen mehr Lehrpersonal einstellen, Bibliotheken modernisieren und kleinere Seminare anbieten. Gegner der Abschaffung weisen außerdem darauf hin, dass Akademiker später meist überdurchschnittlich verdienen und daher einen Beitrag zu ihrer Ausbildung leisten könnten.',
                        'Meiner Meinung nach überwiegen die Argumente für die Abschaffung. Bildung sollte nicht vom Einkommen der Eltern abhängen, denn sonst gehen der Gesellschaft viele Talente verloren. Die Finanzierung der Hochschulen ist zwar ein berechtigtes Anliegen, doch sie sollte durch staatliche Investitionen gesichert werden. Wer nach dem Studium gut verdient, zahlt ohnehin höhere Steuern und trägt so indirekt zur Finanzierung bei.',
                        'Zusammenfassend lässt sich sagen, dass ein gebührenfreies Studium langfristig sowohl dem Einzelnen als auch der Gesellschaft nützt.',
                    ),
                },
                {
                    id: 'testdaf-arg-2',
                    text: 'Immer mehr Hochschulen bieten Lehrveranstaltungen ausschließlich online an. Wägen Sie die Vor- und Nachteile ab und nehmen Sie Stellung.',
                    sample: paras(
                        'Seit der Corona-Pandemie bieten immer mehr Hochschulen ihre Lehrveranstaltungen ausschließlich online an. Diese Entwicklung hat sowohl Vor- als auch Nachteile, die im Folgenden gegeneinander abgewogen werden.',
                        'Ein wichtiger Vorteil der Online-Lehre ist die Flexibilität. Studierende können Vorlesungen von zu Hause aus verfolgen und Aufzeichnungen zu einem Zeitpunkt ansehen, der ihnen passt. Das ist besonders für Studierende mit Kindern oder einem Nebenjob von großer Bedeutung. Darüber hinaus sparen sie Fahrtkosten und Zeit, und die Hochschulen benötigen weniger Räume, was wiederum Kosten senkt. Nicht zuletzt ermöglicht die digitale Lehre auch Menschen aus entfernten Regionen oder aus dem Ausland den Zugang zu bestimmten Studiengängen.',
                        'Dem stehen jedoch erhebliche Nachteile gegenüber. Vielen Studierenden fällt es schwer, sich ohne feste Struktur zu motivieren, sodass die Gefahr eines Studienabbruchs steigt. Außerdem fehlt der persönliche Austausch mit Kommilitonen und Lehrenden, der für das Verständnis komplexer Inhalte und für den Aufbau eines beruflichen Netzwerks wichtig ist. Hinzu kommt, dass praktische Fächer wie Chemie oder Medizin auf Laborarbeit angewiesen sind, die sich kaum digital ersetzen lässt.',
                        'Meiner Ansicht nach ist eine ausschließlich digitale Lehre nicht sinnvoll. Online-Angebote sind eine wertvolle Ergänzung, doch das Studium lebt vom direkten Dialog und von gemeinsamen Erfahrungen. Am besten wäre daher ein hybrides Modell, in dem Vorlesungen online angeboten werden, während Seminare, Übungen und Laborpraktika in Präsenz stattfinden.',
                        'Zusammenfassend lässt sich sagen, dass die Digitalisierung die Lehre bereichern, aber nicht vollständig ersetzen sollte.',
                    ),
                },
                {
                    id: 'testdaf-arg-3',
                    text: 'Sollten Studierende während des Studiums ein Pflichtpraktikum in einem Unternehmen absolvieren? Diskutieren Sie Argumente dafür und dagegen und begründen Sie Ihren Standpunkt.',
                    sample: paras(
                        'Ob Studierende während ihres Studiums ein Pflichtpraktikum in einem Unternehmen absolvieren sollten, ist eine viel diskutierte Frage. Im Folgenden werden die wichtigsten Argumente dafür und dagegen dargestellt.',
                        'Für ein Pflichtpraktikum spricht in erster Linie der Praxisbezug. An der Universität erwerben Studierende vor allem theoretisches Wissen, während sie im Praktikum erfahren, wie dieses Wissen im Berufsalltag angewendet wird. Dadurch können sie besser einschätzen, welcher Beruf zu ihnen passt, und ihre Studienschwerpunkte gezielter wählen. Außerdem knüpfen Praktikanten wertvolle Kontakte, die ihnen später den Berufseinstieg erleichtern. Viele Arbeitgeber erwarten heute ohnehin praktische Erfahrung von Bewerberinnen und Bewerbern.',
                        'Gegen eine Verpflichtung lässt sich jedoch einwenden, dass Praktika das Studium oft verlängern. Zudem sind viele Praktika schlecht oder gar nicht bezahlt, was vor allem Studierende aus finanziell schwächeren Familien benachteiligt. Ein weiteres Problem besteht darin, dass es nicht in allen Regionen und Fachrichtungen genügend Praktikumsplätze gibt. Schließlich werden Praktikanten in manchen Unternehmen nur für einfache Hilfsarbeiten eingesetzt, sodass der Lerneffekt gering bleibt.',
                        'Ich bin der Meinung, dass ein Pflichtpraktikum grundsätzlich sinnvoll ist, weil die Verbindung von Theorie und Praxis für eine gute Ausbildung unverzichtbar ist. Allerdings sollten Hochschulen dafür sorgen, dass die Praktika angemessen vergütet und fachlich betreut werden. Außerdem sollte das Praktikum so in den Studienplan integriert werden, dass sich die Studienzeit nicht verlängert.',
                        'Insgesamt überwiegen also die Vorteile, sofern die Rahmenbedingungen stimmen.',
                    ),
                },
                {
                    id: 'testdaf-arg-4',
                    text: 'Einige Städte sperren ihre Innenstädte für Autos. Ist das ein sinnvoller Weg, um Umweltprobleme zu lösen? Nehmen Sie Stellung.',
                    sample: paras(
                        'Immer mehr Städte sperren ihre Innenstädte ganz oder teilweise für den Autoverkehr. Ob diese Maßnahme ein sinnvoller Weg ist, um Umweltprobleme zu lösen, ist allerdings umstritten.',
                        'Befürworter argumentieren, dass autofreie Innenstädte die Luftqualität deutlich verbessern. Weniger Abgase bedeuten weniger Feinstaub und Stickoxide, was sich positiv auf die Gesundheit der Bewohner auswirkt. Darüber hinaus sinkt der Lärmpegel, und die frei gewordenen Flächen können für Fußwege, Radwege und Grünanlagen genutzt werden. Dadurch wird die Innenstadt attraktiver, und die Menschen verbringen dort gern mehr Zeit. Nicht zuletzt trägt eine solche Maßnahme dazu bei, den Ausstoß von CO₂ zu verringern.',
                        'Kritiker befürchten hingegen, dass Geschäfte in der Innenstadt Kunden verlieren, wenn diese nicht mehr mit dem Auto anreisen können. Außerdem verlagert sich der Verkehr häufig nur in die umliegenden Stadtteile, wo dann mehr Staus und Abgase entstehen. Für ältere Menschen, Menschen mit Behinderung und Pendler aus ländlichen Gebieten kann ein Autoverbot zudem erhebliche Nachteile mit sich bringen.',
                        'Meiner Meinung nach sind autofreie Innenstädte ein sinnvoller Schritt, allerdings nur dann, wenn sie Teil eines umfassenden Verkehrskonzepts sind. Die Städte müssen gleichzeitig den öffentlichen Nahverkehr ausbauen, Park-and-Ride-Plätze am Stadtrand schaffen und Ausnahmen für Lieferverkehr und Menschen mit eingeschränkter Mobilität zulassen. Ein Autoverbot allein löst die Umweltprobleme nicht, es kann jedoch einen wichtigen Beitrag leisten.',
                        'Zusammenfassend lässt sich festhalten, dass die Sperrung der Innenstädte nur in Verbindung mit guten Alternativen zum Auto erfolgreich sein kann.',
                    ),
                },
            ],
        },
    ],
};

export function writingTypes(exam: string): WritingTaskType[] {
    return WRITING_TASKS[exam as ExamValue] ?? WRITING_TASKS.ielts;
}

export function findWritingType(exam: string, key?: string | null) {
    const types = writingTypes(exam);
    return types.find(t => t.key === key) ?? types[0]!;
}

export function randomWritingPrompt(type: WritingTaskType, exceptId?: string) {
    const pool = type.prompts.filter(p => p.id !== exceptId);
    const list = pool.length ? pool : type.prompts;
    return list[Math.floor(Math.random() * list.length)]!;
}

// Задание одной строкой — для проверки текста моделью.
export function writingPromptText(prompt: WritingPrompt): string {
    const lines = [prompt.text];
    for (const p of prompt.points ?? []) lines.push(`- ${p}`);
    for (const p of prompt.posts ?? []) lines.push(`${p.author}: ${p.text}`);
    return lines.join('\n');
}
