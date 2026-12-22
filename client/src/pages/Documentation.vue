<template>
    <div>
        <div class="row align-end justify-space-between">
            <div class="flex">
                <h1 class="va-h1">Docs</h1>
                <p class="va-text-secondary">
                    This Laboratory Information Management System (LIMS) is a web-based application designed to
                    streamline and
                    manage
                    the workflow of laboratory projects and their related data. The system enables
                    researchers to define project details, models like samples and experimens, protocols and images
                    of each model and to visualize data through
                    custom
                    charts.
                </p>
            </div>
        </div>
        <div class="row">
            <div class="flex lg12 md12 sm12 xs12">
                <Card>
                    <template #content>
                        <Accordion :multiple="true">
                            <AccordionTab>
                                <template #header>
                                    <i class="pi pi-pencil mr-2"></i>
                                    <span>Creating a New Project</span>
                                </template>
                                <ol class="va-ordered">
                                    <li>Login</li>
                                    <li>Navigate to the "Project Form" page from the main dashboard.</li>
                                    <li>Fill in the project details:
                                        <ul class="va-unordered">
                                            <li>Project Name: (Required)</li>
                                            <li>Version: (Required)</li>
                                            <li>Description: (Optional)</li>
                                        </ul>
                                    </li>
                                </ol>
                            </AccordionTab>
                            <AccordionTab>
                                <template #header>
                                    <i class="pi pi-info-circle mr-2"></i>
                                    <span>Defining Models</span>
                                </template>
                                <p>Models are the components of a project, like sample and experiments
                                </p>
                                <ul class="va-unordered">
                                    <li>Text Input: For free-text data.</li>
                                    <li>Select: For predefined options.</li>
                                    <li>Range: For numerical ranges.</li>
                                </ul>
                            </AccordionTab>
                            <AccordionTab>
                                <template #header>
                                    <i class="pi pi-upload mr-2"></i>
                                    <span>Importing Project Information from TSV</span>
                                </template>
                                <ul class="va-unordered">
                                    <li>Upload one or more TSV file during project creation to auto-populate
                                        project
                                        details and attributes.
                                    </li>
                                    <li>Map the TSV columns to the corresponding model attributes in the web app.
                                    </li>
                                </ul>
                            </AccordionTab>
                            <AccordionTab>
                                <template #header>
                                    <i class="pi pi-upload mr-2"></i>
                                    <span>Importing Samples and Experiments from TSV</span>
                                </template>
                                <ul class="va-unordered">
                                    <li>Upload a TSV file for samples or experiments.</li>
                                    <li>Map the columns to the corresponding attributes in the model.</li>
                                    <li>The system validates and imports the data.</li>
                                </ul>
                            </AccordionTab>
                            <AccordionTab>
                                <template #header>
                                    <i class="pi pi-chart-bar mr-2"></i>
                                    <span>Data Visualization</span>
                                </template>
                                <ol class="va-ordered">
                                    <li>Select a project from the dashboard.</li>
                                    <li>Navigate to the "Data Visualization" section.</li>
                                    <li>Choose a chart type: (e.g., Line, Bar, Histogram)</li>
                                    <li>Map data fields to the chart axes.</li>
                                    <li>Configure chart options (e.g., labels, colors, sizes).</li>
                                    <li>Generate and view the chart.</li>
                                    <li>Save the chart for future reference or export it as an image.</li>
                                </ol>
                            </AccordionTab>
                            <AccordionTab>
                                <template #header>
                                    <i class="pi pi-file mr-2"></i>
                                    <span>Data Management</span>
                                </template>
                                <ul class="va-unordered">
                                    <li>Download experiment and sample data as TSV.</li>
                                    <li>Download Project schema as YAML.</li>
                                    <li>Export charts as PNG.</li>
                                </ul>
                            </AccordionTab>
                        </Accordion>
                    </template>
                </Card>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import Card from 'primevue/card';
import Accordion from 'primevue/accordion';
import AccordionTab from 'primevue/accordiontab';
</script>
<style scoped>
li {
    line-height: 24px;
}
</style>