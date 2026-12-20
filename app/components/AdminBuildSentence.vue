<template>
    <!-- Импорт «Build a Sentence» в админке (/admin/tasks/add, TOEFL +
         Writing): диалоги, где вторая реплика собирается из частей. -->
    <JsonImportBox
        endpoint="/api/admin/build-sentence/import"
        legend='Import "Build a sentence" from JSON'
        item-name="Item"
        :example="EXAMPLE"
        @imported="emit('saved')"
    >
        A JSON array of items, or an object with "items". Each item needs
        "line" (what the first person says) and "reply". In "reply" put every
        part the student has to place in braces, in the right order; words
        outside braces are shown in place, and the final . ? or ! stays
        outside. Write the parts in lower case, except names and "I": the
        first letter becomes a capital automatically. Optional: "speaker",
        "extra" (parts that are not needed) and "also" (other correct
        sentences made from the same parts). Items that already exist are
        skipped. Up to 500 items and 2 MB per file.
    </JsonImportBox>
</template>

<script setup lang="ts">
const emit = defineEmits<{ saved: [] }>();

const EXAMPLE = JSON.stringify(
    {
        items: [
            {
                speaker: 'Anna',
                line: 'The training session yesterday was really long.',
                reply: '{do you} know {if} {the topics} {were} {useful}?',
                extra: ['did'],
            },
            {
                speaker: 'Mark',
                line: 'Why did you miss the bus this morning?',
                reply: '{I forgot} {to set} {my alarm} {last night}.',
                also: ['Last night I forgot to set my alarm.'],
            },
        ],
    },
    null,
    2,
);
</script>
