"use client"

import type React from "react"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  FilePenLine,
  Database,
  Upload,
  BarChart3,
  FileArchive,
} from "lucide-react"

interface DocSection {
  id: string
  title: string
  icon: React.ComponentType<{ className?: string }>
  body: React.ReactNode
}

const sections: DocSection[] = [
  {
    id: "creating-project",
    title: "Creating a New Project",
    icon: FilePenLine,
    body: (
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Sign in to Scientry.</li>
        <li>From the dashboard, choose &ldquo;New Project&rdquo; to open the project form.</li>
        <li>
          Fill in the project details:
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>Project Name (required)</li>
            <li>Version (required)</li>
            <li>Description (optional)</li>
          </ul>
        </li>
      </ol>
    ),
  },
  {
    id: "defining-models",
    title: "Defining Models",
    icon: Database,
    body: (
      <div className="space-y-2">
        <p>
          Models are the building blocks of a project &mdash; for example, samples and
          experiments. Each model is made of fields, and each field has a type:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <span className="font-medium text-foreground">Text</span> &mdash; free-text data.
          </li>
          <li>
            <span className="font-medium text-foreground">Select</span> &mdash; a value chosen
            from a predefined list of options.
          </li>
          <li>
            <span className="font-medium text-foreground">Number</span> &mdash; a numeric value,
            optionally constrained to a range.
          </li>
          <li>
            <span className="font-medium text-foreground">Date</span> &mdash; a calendar date,
            useful for trend charts.
          </li>
        </ul>
        <p>
          Models can also reference another model (e.g. an experiment referencing a sample),
          which powers the relationship graph on the project page and cascades deletes to
          dependent records.
        </p>
      </div>
    ),
  },
  {
    id: "importing-project-tsv",
    title: "Importing Project Information from TSV",
    icon: Upload,
    body: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          During project creation, upload one or more TSV files to auto-populate project
          details and model attributes.
        </li>
        <li>Map the TSV columns to the corresponding model attributes in the web app.</li>
      </ul>
    ),
  },
  {
    id: "importing-records-tsv",
    title: "Importing Samples and Experiments from TSV",
    icon: Upload,
    body: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Open a model&apos;s records page and choose &ldquo;Import&rdquo;.</li>
        <li>Upload a TSV file containing rows for that model.</li>
        <li>Map each TSV column to the corresponding model field.</li>
        <li>
          If the model references another model, map the columns that compose the referenced
          record&apos;s identifier.
        </li>
        <li>
          Choose how to handle rows that match existing records &mdash; skip them, or update
          them in place &mdash; then run the import. The first wrong row stops it, and the message names
          the row. The rows before it are saved.
        </li>
      </ul>
    ),
  },
  {
    id: "data-visualization",
    title: "Data Visualization",
    icon: BarChart3,
    body: (
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Select a project from the dashboard.</li>
        <li>Open a model and go to its records or field-distribution charts.</li>
        <li>Choose a chart type: bars, a pie or a doughnut. A date is always a monthly trend.</li>
        <li>Pick the field(s) to visualize and, optionally, respect the active record filters.</li>
        <li>Generate the chart and export it as a PNG for reports or presentations.</li>
      </ol>
    ),
  },
  {
    id: "data-management",
    title: "Data Management",
    icon: FileArchive,
    body: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Search records by keyword (record id and text attributes) or with the filter panel.</li>
        <li>
          Tick records in the table to export or delete just those; deleting a record also deletes the
          records of the models below it.
        </li>
        <li>Download a model&apos;s records as a TSV report, with the current filters applied.</li>
        <li>
          Archive a project to make it read-only without deleting its data. An administrator can
          delete an archived project for good (its audit history is kept).
        </li>
        <li>Change your own password from the user menu at the bottom of the sidebar.</li>
        <li>Export charts as PNG images.</li>
        <li>
          Review the project&apos;s activity feed to see who created, updated, or deleted
          records, models, and files.
        </li>
      </ul>
    ),
  },
]

export default function DocsPage() {
  return (
    <>
      <PageHeader title="Documentation" description="Guides for working with Scientry" />

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 lg:p-6">
          <Card>
            <CardHeader>
              <CardTitle>What is Scientry?</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Scientry is a web-based Laboratory Information Management System (LIMS)
                designed to streamline and manage the workflow of laboratory projects and their
                related data. It lets researchers define project details, models such as samples
                and experiments, upload protocols and images for each model, and visualize data
                through custom charts.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Accordion type="multiple" className="w-full">
                {sections.map((section) => (
                  <AccordionItem key={section.id} value={section.id}>
                    <AccordionTrigger>
                      <span className="flex items-center gap-2">
                        <section.icon className="size-4 text-primary" />
                        {section.title}
                      </span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="text-sm text-muted-foreground [&_ol]:leading-6 [&_ul]:leading-6">
                        {section.body}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
      </div>
    </>
  )
}
