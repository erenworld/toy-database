describe 'database' do
    before do
        File.delete("test.db") if File.exist?("test.db")
    end

    def run_script(commands)
        raw_output = nil
        IO.popen("./db test.db", "r+") do |pipe|
            commands.each do |command|
                pipe.puts command
            end

            pipe.close_write

            # Read entire outpu
            raw_output = pipe.gets(nil)
        end
        raw_output.split("\n")
    end

    it 'insert and retrieve a row' do
        result = run_script([
            "insert 1 user1 person1@example.com",
            "select",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > Executed.",
            "sqlite > (1, user1, person1@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'splits a full leaf on the 14th insert' do
        script = (1..14).map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << ".btree"
        script << ".exit"
        result = run_script(script)
        expect(result[14..]).to eq([
            "sqlite > Tree:",
            "- internal (size 1)",
            "  - leaf (size 7): 1 2 3 4 5 6 7",
            "  - key 7",
            "  - leaf (size 7): 8 9 10 11 12 13 14",
            "sqlite > ",
        ])
    end

    it 'inserts into the right leaf after a split' do
        script = (1..15).map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << ".btree"
        script << ".exit"
        result = run_script(script)
        expect(result[15..]).to eq([
            "sqlite > Tree:",
            "- internal (size 1)",
            "  - leaf (size 7): 1 2 3 4 5 6 7",
            "  - key 7",
            "  - leaf (size 8): 8 9 10 11 12 13 14 15",
            "sqlite > ",
        ])
    end

    it 'rejects a duplicate id after a split' do
        script = (1..14).map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << "insert 10 user10 person10@example.com"
        script << ".exit"
        result = run_script(script)
        expect(result[14..]).to eq([
            "sqlite > Error: Duplicate key.",
            "sqlite > ",
        ])
    end

    it 'rejects a duplicate of the separator key' do
        script = (1..14).map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << "insert 7 user7 person7@example.com"
        script << ".exit"
        result = run_script(script)
        expect(result[14..]).to eq([
            "sqlite > Error: Duplicate key.",
            "sqlite > ",
        ])
    end

    it 'allows inserting strings that are the maximum length' do
        long_username = "a"*32
        long_email = "a"*255
        script = [
            "insert 1 #{long_username} #{long_email}",
            "select",
            ".exit",
        ]
        result = run_script(script)
        expect(result).to match_array([
            "sqlite > Executed.",
            "sqlite > (1, #{long_username}, #{long_email})",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'prints error message if strings are too long' do
        long_username = "a"*33
        long_email = "a"*256
        script = [
            "insert 1 #{long_username} #{long_email}",
            "select",
            ".exit",
        ]
        result = run_script(script)
        expect(result).to match_array([
            "sqlite > String is too long.",
            "sqlite > Executed.",
            "sqlite > ",
        ])
    end

    it 'prints an error message if id is negative' do 
        script = [
            "insert -1 erenturkoglu eren@turkoglu.com",
            "select",
            ".exit",
        ]
        result = run_script(script)
        expect(result).to match_array([
            "sqlite > ID must be positive.",
            "sqlite > Executed.",
            "sqlite > ",
        ])
    end

    it 'keeps 13 rows (one full leaf) after reopening' do
        script = (1..13).map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << ".exit"
        run_script(script)
        result = run_script([
            "select",
            ".exit",
        ])
        # 13 rows + "Executed." + final prompt
        expect(result.size).to eq(15)
        expect(result[0]).to eq("sqlite > (1, user1, person1@example.com)")
        expect(result[-3]).to eq("(13, user13, person13@example.com)")
    end

    it 'prints constants' do
        result = run_script([
            ".constants",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > Constants:",
            "ROW_SIZE: 293",
            "COMMON_NODE_HEADER_SIZE: 6",
            "LEAF_NODE_HEADER_SIZE: 10",
            "LEAF_NODE_CELL_SIZE: 297",
            "LEAF_NODE_SPACE_FOR_CELLS: 4086",
            "LEAF_NODE_MAX_CELLS: 13",
            "sqlite > ",
        ])
    end

    it 'prints the structure of a one-node btree' do
        script = [3, 1, 2].map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << ".btree"
        script << ".exit"
        result = run_script(script)
        expect(result).to match_array([
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Tree:",
            "- leaf (size 3): 1 2 3",
            "sqlite > ",
        ])
    end

    it 'prints the same btree after reopening the file' do
        run_script([
            "insert 1 user1 person1@example.com",
            "insert 2 user2 person2@example.com",
            ".exit",
        ])
        result = run_script([
            ".btree",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > Tree:",
            "- leaf (size 2): 1 2",
            "sqlite > ",
        ])
    end

    it 'prints an empty leaf for a new database' do
        result = run_script([
            ".btree",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > Tree:",
            "- leaf (size 0):",
            "sqlite > ",
        ])
    end

    it 'rejects a non-numeric id' do
        result = run_script([
            "insert abc user1 person1@example.com",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > Syntax error. Could not parse statement.",
            "sqlite > ",
        ])
    end

    it 'rejects keywords that only start with insert' do
        result = run_script([
            "insertfoo 1 user1 person1@example.com",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > Unrecognized keyword at start of 'insertfoo 1 user1 person1@example.com'.",
            "sqlite > ",
        ])
    end

    it 'keeps data after end of input (Ctrl-D)' do
        run_script([
            "insert 1 user1 person1@example.com",
        ])
        result = run_script([
            "select",
            ".exit",
        ])
        expect(result).to match_array([
            "sqlite > (1, user1, person1@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'keeps data after closing connection' do 
        result1 = run_script([
            "insert 1 user1 person1@example.com",
            ".exit",
        ])
        expect(result1).to match_array([
            "sqlite > Executed.",
            "sqlite > ",
        ])
        result2 = run_script([
            "select",
            ".exit"
        ])
        expect(result2).to match_array([
            "sqlite > (1, user1, person1@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'prints an error message if there is a duplicate id' do
        result = run_script([
            "insert 1 user1 person1@example.com",
            "insert 1 user1 person1@example.com",
            "select",
            ".exit",
        ])
        expect(result).to eq([
            "sqlite > Executed.",
            "sqlite > Error: Duplicate key.",
            "sqlite > (1, user1, person1@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'keeps rows sorted by id' do
        result = run_script([
            "insert 3 user3 person3@example.com",
            "insert 1 user1 person1@example.com",
            "insert 2 user2 person2@example.com",
            "select",
            ".exit",
        ])
        expect(result).to eq([
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > (1, user1, person1@example.com)",
            "(2, user2, person2@example.com)",
            "(3, user3, person3@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'sorts rows inserted in reverse order' do
        script = [5, 4, 3, 2, 1].map do |i|
            "insert #{i} user#{i} person#{i}@example.com"
        end
        script << "select"
        script << ".exit"
        result = run_script(script)
        expect(result).to eq([
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > (1, user1, person1@example.com)",
            "(2, user2, person2@example.com)",
            "(3, user3, person3@example.com)",
            "(4, user4, person4@example.com)",
            "(5, user5, person5@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end

    it 'rejects a duplicate in the middle and keeps the order' do
        result = run_script([
            "insert 1 user1 person1@example.com",
            "insert 3 user3 person3@example.com",
            "insert 2 user2 person2@example.com",
            "insert 2 userX personX@example.com",
            "select",
            ".exit",
        ])
        expect(result).to eq([
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Executed.",
            "sqlite > Error: Duplicate key.",
            "sqlite > (1, user1, person1@example.com)",
            "(2, user2, person2@example.com)",
            "(3, user3, person3@example.com)",
            "Executed.",
            "sqlite > ",
        ])
    end
end
