<template>
    <!-- Импорт TOEFL Reading в админке (/admin/tasks/add, TOEFL + Reading):
         тексты с пропущенными буквами и тексты с вопросами. -->
    <JsonImportBox
        endpoint="/api/admin/toefl-reading/import"
        legend="Import TOEFL Reading from JSON"
        item-name="Item"
        :example="EXAMPLE"
        @imported="emit('saved')"
    >
        A JSON array of items, or an object with "items". Each item needs
        "type", "title" and "text". Type "complete_words": put the missing
        letters in braces, like mo{ve}; each word is worth one point. Type
        "passage": add "questions", and make each "answer" exactly the same as
        one of its "options" (a list of answers makes a multiple-choice
        question). Texts that already exist are skipped. Up to 200 items and
        2 MB per file.
    </JsonImportBox>
</template>

<script setup lang="ts">
const emit = defineEmits<{ saved: [] }>();

const EXAMPLE = JSON.stringify(
    {
        items: [
            {
                type: 'complete_words',
                title: 'Bird Migration',
                text: 'Many birds travel long distances every year. They mo{ve} south in win{ter} to find fo{od} and warmer wea{ther}.',
            },
            {
                type: 'passage',
                title: 'Coral Reefs',
                text: 'Coral reefs cover a tiny part of the ocean floor, yet they support about a quarter of all marine species. …\n\nWarmer water can cause corals to lose the algae that feed them. …',
                questions: [
                    {
                        question: 'What is the passage mainly about?',
                        options: [
                            'Why coral reefs matter and what threatens them',
                            'How fish find food in the open ocean',
                            'How algae are grown in laboratories',
                            'Why ocean water is salty',
                        ],
                        answer: 'Why coral reefs matter and what threatens them',
                    },
                ],
            },
        ],
    },
    null,
    2,
);
</script>
