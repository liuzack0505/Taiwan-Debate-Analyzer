## ADDED Requirements

### Requirement: The examples folder has the public collections
The file `collections.json` in the examples folder SHALL list the local collections in their order, with their ids and names, and in each only the runs that are published. A collection with no published run SHALL NOT be listed. The file SHALL be written again after every change of a collection, every move of a run, every publish and every unpublish, so that a change of a collection needs no republish; it SHALL NOT be written when nothing is published and the file does not exist. A change of a collection SHALL NOT mark the published copy as changed.

#### Scenario: Rename
- **WHEN** the user renames a collection that has a published run
- **THEN** `collections.json` in the examples folder has the new name, and the publish control still says that the published copy is current

#### Scenario: Unpublished run
- **WHEN** a collection has one published run and one that is not published
- **THEN** `collections.json` in the examples folder lists only the published run in that collection
